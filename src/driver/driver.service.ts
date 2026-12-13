import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/database/prisma.service';
import { MailService } from 'src/mail/mail.service';
import { SubmitDriverOnboardingDto } from './dto/submit-driver-onboarding.dto';
import { CreateWeeklyRefundDto } from './dto/create-weekly-refund.dto';
import {
  driver_verification_status,
  identity_document_type,
  driver_contact_type,
} from '@prisma/client';
import { toPublicUrl } from './storage.config';

const DRIVER_ROLES = ['Driver', 'DRIVER'];

const startOfWeek = (date: Date): Date => {
  const d = new Date(date);
  const day = d.getDay();
  const diff = (day + 6) % 7; // Monday start
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d;
};

@Injectable()
export class DriverService {
  private readonly logger = new Logger(DriverService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

  private isDriver(user: any): boolean {
    return DRIVER_ROLES.includes((user?.role || '').toString());
  }

  private async getDriverRecord(userId: string) {
    return this.prisma.driver.findUnique({ where: { userId } });
  }

  private async requireVerifiedDriver(user: any) {
    if (!this.isDriver(user)) {
      throw new ForbiddenException('Only drivers can access this resource');
    }
    const driver = await this.getDriverRecord(user.id);
    if (!driver) {
      throw new NotFoundException('Driver profile not found');
    }
    // Only applications submitted through the new onboarding flow
    // (onboardingSubmittedAt set) are gated on admin verification.
    const submitted = !!driver.onboardingSubmittedAt;
    if (
      submitted &&
      driver.verificationStatus !== driver_verification_status.Approved
    ) {
      throw new ForbiddenException(
        'Your account is pending verification. You will get access once an administrator approves your documents.',
      );
    }
    return driver;
  }

  /**
   * Submit the 3-step driver onboarding application (personal details,
   * identity document, referee & guarantor) as multipart form data.
   */
  async submitOnboarding(
    user: any,
    dto: SubmitDriverOnboardingDto,
    files: {
      passportPhoto?: Express.Multer.File[];
      identityDocument?: Express.Multer.File[];
    },
  ) {
    if (!this.isDriver(user)) {
      throw new ForbiddenException('Only drivers can submit onboarding');
    }

    const required: Array<[string, unknown]> = [
      ['first_name', dto.first_name],
      ['last_name', dto.last_name],
      ['phone_number', dto.phone_number],
      ['age', dto.age],
      ['gender', dto.gender],
      ['height', dto.height],
      ['blood_group', dto.blood_group],
      ['document_type', dto.document_type],
      ['document_number', dto.document_number],
      ['issuing_country', dto.issuing_country],
      ['referee_name', dto.referee_name],
      ['referee_phone', dto.referee_phone],
      ['guarantor_name', dto.guarantor_name],
      ['guarantor_phone', dto.guarantor_phone],
    ];
    const missing = required
      .filter(
        ([, v]) =>
          v === undefined ||
          v === null ||
          (typeof v === 'string' && v.trim() === ''),
      )
      .map(([k]) => k);
    if (missing.length) {
      throw new BadRequestException(
        `Missing required fields: ${missing.join(', ')}`,
      );
    }

    const passportPhotoUrl = toPublicUrl(files?.passportPhoto?.[0]);
    const identityDocumentUrl = toPublicUrl(files?.identityDocument?.[0]);
    if (!passportPhotoUrl) {
      throw new BadRequestException('Passport photo is required');
    }
    if (!identityDocumentUrl) {
      throw new BadRequestException('Identity document upload is required');
    }

    const age = Number.parseInt(String(dto.age), 10);
    if (Number.isNaN(age) || age < 18 || age > 100) {
      throw new BadRequestException('Age must be between 18 and 100');
    }

    if (dto.email) {
      const normalized = dto.email.toLowerCase().trim();
      const emailOwner = await this.prisma.user_profiles.findUnique({
        where: { email: normalized },
      });
      if (emailOwner && emailOwner.id !== user.id) {
        throw new BadRequestException('This email is already in use');
      }
      dto.email = normalized;
    }

    const documentType = dto.document_type as identity_document_type;
    const dateOfBirth = dto.date_of_birth ? new Date(dto.date_of_birth) : null;

    const driver = await this.prisma.$transaction(async (tx) => {
      const record = await tx.driver.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          licenseNumber: dto.license_number || null,
          address: dto.address || null,
          emergencyPhone: dto.emergency_phone || null,
          emergencyContactName: dto.emergency_contact_name || null,
          dateOfBirth:
            dateOfBirth && !Number.isNaN(dateOfBirth.getTime())
              ? dateOfBirth
              : null,
          middleName: dto.middle_name || null,
          age,
          gender: dto.gender,
          height: dto.height,
          bloodGroup: dto.blood_group,
          passportPhotoUrl,
          verificationStatus: driver_verification_status.Pending,
          onboardingSubmittedAt: new Date(),
          verifiedAt: null,
          verifiedById: null,
          rejectionReason: null,
        },
        update: {
          licenseNumber: dto.license_number || null,
          address: dto.address || null,
          emergencyPhone: dto.emergency_phone || null,
          emergencyContactName: dto.emergency_contact_name || null,
          dateOfBirth:
            dateOfBirth && !Number.isNaN(dateOfBirth.getTime())
              ? dateOfBirth
              : null,
          middleName: dto.middle_name || null,
          age,
          gender: dto.gender,
          height: dto.height,
          bloodGroup: dto.blood_group,
          passportPhotoUrl,
          verificationStatus: driver_verification_status.Pending,
          onboardingSubmittedAt: new Date(),
          verifiedAt: null,
          verifiedById: null,
          rejectionReason: null,
        },
      });

      await tx.driver_document.deleteMany({ where: { driverId: record.id } });
      await tx.driver_document.create({
        data: {
          driverId: record.id,
          type: documentType,
          documentNumber: dto.document_number,
          issuingCountry: dto.issuing_country,
          fileUrl: identityDocumentUrl,
          status: driver_verification_status.Pending,
        },
      });

      await tx.driver_contact.deleteMany({ where: { driverId: record.id } });
      await tx.driver_contact.createMany({
        data: [
          {
            driverId: record.id,
            type: driver_contact_type.Referee,
            fullName: dto.referee_name,
            phoneNumber: dto.referee_phone,
            relationship: dto.referee_relationship || null,
          },
          {
            driverId: record.id,
            type: driver_contact_type.Guarantor,
            fullName: dto.guarantor_name,
            phoneNumber: dto.guarantor_phone,
            relationship: dto.guarantor_relationship || null,
          },
        ],
      });

      // Keep the account profile in sync with the onboarding details
      await tx.user_profiles.update({
        where: { id: user.id },
        data: {
          first_name: dto.first_name,
          last_name: dto.last_name,
          phone_number: dto.phone_number,
          ...(dto.email ? { email: dto.email.toLowerCase() } : {}),
        },
      });

      return record;
    });

    // Acknowledge receipt - verification is now underway
    try {
      const profile = await this.prisma.user_profiles.findUnique({
        where: { id: user.id },
      });
      await this.mailService.sendDriverOnboardingReceivedEmail(
        profile?.email || user.email,
        {
          firstName: dto.first_name,
          lastName: dto.last_name,
          email: profile?.email || user.email,
        },
      );
    } catch (error) {
      this.logger.error(
        `Failed to send onboarding receipt email: ${(error as Error).message}`,
      );
    }

    return {
      message:
        'Your onboarding application has been received and is undergoing verification.',
      verificationStatus: driver.verificationStatus,
    };
  }

  /** Full onboarding details for the driver's profile page. */
  async getOnboardingProfile(user: any) {
    if (!this.isDriver(user)) {
      throw new ForbiddenException('Only drivers can access this resource');
    }
    const driver = await this.prisma.driver.findUnique({
      where: { userId: user.id },
      include: {
        user: true,
        documents: { orderBy: { createdAt: 'asc' } },
        contacts: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!driver) {
      throw new NotFoundException('Driver profile not found');
    }

    const { user: profile, verifiedBy, ...rest } = driver as any;
    return {
      ...rest,
      firstName: profile?.first_name || '',
      lastName: profile?.last_name || '',
      email: profile?.email || null,
      phoneNumber: profile?.phone_number || null,
    };
  }

  /** Dashboard payload: currently assigned vehicle + assignment info. */
  async getDashboard(user: any) {
    const driver = await this.requireVerifiedDriver(user);

    const assignment = await this.prisma.vehicle_assignment.findFirst({
      where: { driverId: driver.id, status: 'Active' },
      include: { vehicle: true },
      orderBy: { startDate: 'desc' },
    });

    return {
      driver: {
        id: driver.id,
        verificationStatus: driver.verificationStatus,
      },
      vehicle: assignment?.vehicle
        ? {
            id: assignment.vehicle.id,
            plateNumber: assignment.vehicle.plateNumber,
            make: assignment.vehicle.make,
            model: assignment.vehicle.model,
            year: assignment.vehicle.year,
            color: assignment.vehicle.color,
            status: assignment.vehicle.status,
            currentMileage: assignment.vehicle.currentMileage,
          }
        : null,
      assignment: assignment
        ? {
            id: assignment.id,
            weeklyPayment: assignment.weeklyPayment,
            startDate: assignment.startDate,
            endDate: assignment.endDate,
            startOdometer: assignment.startOdometer,
          }
        : null,
    };
  }

  async listRefunds(user: any) {
    const driver = await this.requireVerifiedDriver(user);
    return this.prisma.weekly_refund.findMany({
      where: { driverId: driver.id },
      include: { vehicle: true },
      orderBy: { weekStartDate: 'desc' },
    });
  }

  async createRefund(user: any, dto: CreateWeeklyRefundDto) {
    const driver = await this.requireVerifiedDriver(user);

    const assignment = await this.prisma.vehicle_assignment.findFirst({
      where: { driverId: driver.id, status: 'Active' },
      include: { vehicle: true },
    });
    if (!assignment) {
      throw new BadRequestException('No active vehicle assignment found');
    }

    const parsed = dto.week_start_date
      ? new Date(dto.week_start_date)
      : new Date();
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException('Invalid week_start_date');
    }
    const weekStart = startOfWeek(parsed);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);

    try {
      return await this.prisma.weekly_refund.create({
        data: {
          driverId: driver.id,
          vehicleId: assignment.vehicleId,
          assignmentId: assignment.id,
          weekStartDate: weekStart,
          weekEndDate: weekEnd,
          amount: dto.amount,
          notes: dto.notes || null,
        },
        include: { vehicle: true },
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException(
          'A refund has already been submitted for this week',
        );
      }
      throw error;
    }
  }

  async listRepairs(user: any) {
    await this.requireVerifiedDriver(user);
    return this.prisma.repair.findMany({
      where: { reportedById: user.id },
      include: { vehicle: true },
      orderBy: { reportedAt: 'desc' },
    });
  }

  async reportFault(
    user: any,
    dto: { issue_category: string; description: string; vehicle_id?: string },
    photos: Express.Multer.File[],
  ) {
    const driver = await this.requireVerifiedDriver(user);

    if (!dto.issue_category?.trim() || !dto.description?.trim()) {
      throw new BadRequestException(
        'issue_category and description are required',
      );
    }

    let vehicleId = dto.vehicle_id;
    if (!vehicleId) {
      const assignment = await this.prisma.vehicle_assignment.findFirst({
        where: { driverId: driver.id, status: 'Active' },
      });
      vehicleId = assignment?.vehicleId;
    }
    if (!vehicleId) {
      throw new BadRequestException(
        'No vehicle is assigned to report a fault on',
      );
    }

    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id: vehicleId },
    });
    if (!vehicle) {
      throw new NotFoundException('Vehicle not found');
    }

    const photoUrls = (photos || [])
      .map((f) => toPublicUrl(f))
      .filter((u): u is string => !!u);

    const [repair] = await this.prisma.$transaction([
      this.prisma.repair.create({
        data: {
          vehicleId,
          reportedById: user.id,
          issueCategory: dto.issue_category,
          description: dto.description,
          photos: photoUrls,
          status: 'Reported',
        },
        include: { vehicle: true },
      }),
      this.prisma.vehicle.update({
        where: { id: vehicleId },
        data: { status: 'Fault_Reported' },
      }),
    ]);

    return repair;
  }

  // ---------------- Admin verification ----------------

  async listDriverVerifications(status?: string) {
    const verificationStatus =
      status === 'All'
        ? undefined
        : (status as driver_verification_status) ||
          driver_verification_status.Pending;

    const drivers = await this.prisma.driver.findMany({
      where: verificationStatus ? { verificationStatus } : {},
      include: {
        user: true,
        documents: true,
        contacts: true,
      },
      orderBy: { onboardingSubmittedAt: 'desc' },
    });

    return drivers.map((d) => this.formatVerification(d));
  }

  async getDriverVerification(driverId: string) {
    const driver = await this.prisma.driver.findUnique({
      where: { id: driverId },
      include: {
        user: true,
        documents: { include: { reviewedBy: true } },
        contacts: true,
        verifiedBy: true,
      },
    });
    if (!driver) {
      throw new NotFoundException('Driver not found');
    }

    const driverName = [driver.user?.first_name, driver.user?.last_name]
      .filter(Boolean)
      .join(' ');
    const vehicleLabel = (v: any) =>
      v ? `${v.make} ${v.model} (${v.plateNumber})` : null;

    const [assignments, refunds, repairs] = await Promise.all([
      this.prisma.vehicle_assignment.findMany({
        where: { driverId },
        include: {
          vehicle: {
            select: { plateNumber: true, make: true, model: true },
          },
          assignedBy: { select: { first_name: true, last_name: true } },
        },
        orderBy: { startDate: 'desc' },
      }),
      this.prisma.weekly_refund.findMany({
        where: { driverId },
        include: {
          vehicle: {
            select: { plateNumber: true, make: true, model: true },
          },
        },
        orderBy: { weekStartDate: 'desc' },
        take: 20,
      }),
      this.prisma.repair.findMany({
        where: { reportedById: driver.userId },
        include: {
          vehicle: {
            select: { plateNumber: true, make: true, model: true },
          },
        },
        orderBy: { reportedAt: 'desc' },
        take: 20,
      }),
    ]);

    return {
      ...this.formatVerification(driver),
      assignments: assignments.map((a) => ({
        id: a.id,
        vehicle: a.vehicle
          ? {
              plateNumber: a.vehicle.plateNumber,
              make: a.vehicle.make,
              model: a.vehicle.model,
            }
          : null,
        weeklyPayment: a.weeklyPayment,
        startDate: a.startDate,
        endDate: a.endDate,
        status: a.status,
        assignedById: a.assignedById,
        assignedByName:
          a.assignedByName ||
          [a.assignedBy?.first_name, a.assignedBy?.last_name]
            .filter(Boolean)
            .join(' ') ||
          null,
        assignedAt: a.assignedAt,
      })),
      refunds: refunds.map((r) => ({
        id: r.id,
        driverName,
        vehicle: r.vehicle
          ? {
              plateNumber: r.vehicle.plateNumber,
              make: r.vehicle.make,
              model: r.vehicle.model,
              label: vehicleLabel(r.vehicle),
            }
          : null,
        weekStartDate: r.weekStartDate,
        weekEndDate: r.weekEndDate,
        amount: r.amount,
        status: r.status,
        submittedAt: r.submittedAt,
      })),
      repairs: repairs.map((r) => ({
        id: r.id,
        driverName,
        vehicle: r.vehicle
          ? {
              plateNumber: r.vehicle.plateNumber,
              make: r.vehicle.make,
              model: r.vehicle.model,
              label: vehicleLabel(r.vehicle),
            }
          : null,
        issueCategory: r.issueCategory,
        description: r.description,
        status: r.status,
        reportedAt: r.reportedAt,
      })),
    };
  }

  async reviewDriver(
    driverId: string,
    reviewer: any,
    action: 'APPROVE' | 'REJECT',
    reason?: string,
  ) {
    const driver = await this.prisma.driver.findUnique({
      where: { id: driverId },
      include: { user: true, documents: true },
    });
    if (!driver) {
      throw new NotFoundException('Driver not found');
    }

    const approved = action === 'APPROVE';
    const newStatus = approved
      ? driver_verification_status.Approved
      : driver_verification_status.Rejected;

    await this.prisma.$transaction(async (tx) => {
      await tx.driver.update({
        where: { id: driverId },
        data: {
          verificationStatus: newStatus,
          verifiedAt: approved ? new Date() : null,
          verifiedById: approved ? reviewer.id : null,
          rejectionReason: approved ? null : reason || null,
        },
      });
      if (driver.documents.length) {
        await tx.driver_document.updateMany({
          where: { driverId },
          data: {
            status: newStatus,
            reviewedById: reviewer.id,
            reviewedAt: new Date(),
            rejectionReason: approved ? null : reason || null,
          },
        });
      }
    });

    const account = await this.prisma.users.findUnique({
      where: { id: driver.userId },
    });
    const email = account?.email || driver.user?.email || '';
    if (!email) {
      this.logger.warn(
        `No email found for driver ${driverId}; skipping notification`,
      );
    }
    const name = {
      firstName: driver.user?.first_name || '',
      lastName: driver.user?.last_name || '',
      email: email || '',
    };
    try {
      if (!email) throw new Error('missing recipient email');
      if (approved) {
        await this.mailService.sendDriverVerifiedEmail(email, {
          ...name,
          dashboardUrl: process.env.FRONTEND_URL?.split(',')[0] || '',
        });
      } else {
        await this.mailService.sendDriverVerificationRejectedEmail(email, {
          ...name,
          reason: reason || 'Your documents could not be verified.',
        });
      }
    } catch (error) {
      this.logger.error(
        `Failed to send verification email to ${email}: ${(error as Error).message}`,
      );
    }

    return this.getDriverVerification(driverId);
  }

  /** Assignment history for a driver (audit: who assigned, when). */
  async listDriverAssignments(driverId: string) {
    const driver = await this.prisma.driver.findUnique({
      where: { id: driverId },
    });
    if (!driver) {
      throw new NotFoundException('Driver not found');
    }

    const assignments = await this.prisma.vehicle_assignment.findMany({
      where: { driverId },
      include: {
        vehicle: {
          select: { id: true, plateNumber: true, make: true, model: true },
        },
        assignedBy: { select: { first_name: true, last_name: true } },
      },
      orderBy: { startDate: 'desc' },
    });

    return assignments.map((a) => ({
      id: a.id,
      vehicleId: a.vehicleId,
      vehicle: a.vehicle
        ? {
            plateNumber: a.vehicle.plateNumber,
            make: a.vehicle.make,
            model: a.vehicle.model,
          }
        : null,
      weeklyPayment: a.weeklyPayment,
      startDate: a.startDate,
      endDate: a.endDate,
      status: a.status,
      assignedById: a.assignedById,
      assignedByName:
        a.assignedByName ||
        [a.assignedBy?.first_name, a.assignedBy?.last_name]
          .filter(Boolean)
          .join(' ') ||
        null,
      assignedAt: a.assignedAt,
    }));
  }

  /** All drivers' weekly refunds + fault reports (admin Reports tab). */
  async listDriverReports() {
    const vehicleSelect = {
      plateNumber: true,
      make: true,
      model: true,
    } as const;
    const nameOf = (...parts: (string | null | undefined)[]) =>
      parts.filter(Boolean).join(' ') || null;

    const [refunds, repairs] = await Promise.all([
      this.prisma.weekly_refund.findMany({
        include: {
          driver: {
            include: {
              user: { select: { first_name: true, last_name: true } },
            },
          },
          vehicle: { select: vehicleSelect },
          confirmedBy: { select: { first_name: true, last_name: true } },
        },
        orderBy: { weekStartDate: 'desc' },
      }),
      this.prisma.repair.findMany({
        include: {
          vehicle: { select: vehicleSelect },
          reportedBy: { select: { first_name: true, last_name: true } },
        },
        orderBy: { reportedAt: 'desc' },
      }),
    ]);

    const vehicleLabel = (
      v: {
        plateNumber: string;
        make: string;
        model: string;
      } | null,
    ) => (v ? `${v.make} ${v.model} (${v.plateNumber})` : null);

    return {
      refunds: refunds.map((r) => ({
        id: r.id,
        driverId: r.driverId,
        driverName: nameOf(
          r.driver?.user?.first_name,
          r.driver?.user?.last_name,
        ),
        vehicle: r.vehicle
          ? {
              plateNumber: r.vehicle.plateNumber,
              make: r.vehicle.make,
              model: r.vehicle.model,
              label: vehicleLabel(r.vehicle),
            }
          : null,
        weekStartDate: r.weekStartDate,
        weekEndDate: r.weekEndDate,
        amount: r.amount,
        status: r.status,
        notes: r.notes,
        submittedAt: r.submittedAt,
        confirmedAt: r.confirmedAt,
        confirmedByName: nameOf(
          r.confirmedBy?.first_name,
          r.confirmedBy?.last_name,
        ),
        disputedAt: r.disputedAt,
        disputeReason: r.disputeReason,
      })),
      repairs: repairs.map((r) => ({
        id: r.id,
        driverName: nameOf(r.reportedBy?.first_name, r.reportedBy?.last_name),
        vehicle: r.vehicle
          ? {
              plateNumber: r.vehicle.plateNumber,
              make: r.vehicle.make,
              model: r.vehicle.model,
              label: vehicleLabel(r.vehicle),
            }
          : null,
        issueCategory: r.issueCategory,
        description: r.description,
        status: r.status,
        estimateCost: r.estimateCost,
        finalCost: r.finalCost,
        reportedAt: r.reportedAt,
      })),
    };
  }

  /** Confirm a submitted weekly payment as received (admin). */
  async confirmWeeklyPayment(paymentId: string, admin: any) {
    const payment = await this.prisma.weekly_refund.findUnique({
      where: { id: paymentId },
    });
    if (!payment) {
      throw new NotFoundException('Weekly payment not found');
    }
    if (!['Pending', 'Disputed'].includes(payment.status)) {
      throw new BadRequestException(
        `Cannot confirm a payment with status ${payment.status}`,
      );
    }
    return this.prisma.weekly_refund.update({
      where: { id: paymentId },
      data: {
        status: 'Confirmed',
        confirmedAt: new Date(),
        confirmedById: admin.id,
        disputedAt: null,
        disputeReason: null,
      },
    });
  }

  /** Mark a submitted weekly payment as disputed (admin). */
  async disputeWeeklyPayment(paymentId: string, admin: any, reason?: string) {
    const payment = await this.prisma.weekly_refund.findUnique({
      where: { id: paymentId },
    });
    if (!payment) {
      throw new NotFoundException('Weekly payment not found');
    }
    if (payment.status !== 'Pending') {
      throw new BadRequestException(
        `Cannot dispute a payment with status ${payment.status}`,
      );
    }
    return this.prisma.weekly_refund.update({
      where: { id: paymentId },
      data: {
        status: 'Disputed',
        disputedAt: new Date(),
        disputeReason: reason?.trim() || null,
      },
    });
  }

  /** All vehicle assignments across drivers (admin vehicle-assignments tab). */
  async listVehicleAssignments() {
    const assignments = await this.prisma.vehicle_assignment.findMany({
      include: {
        vehicle: {
          select: { id: true, plateNumber: true, make: true, model: true },
        },
        driver: {
          include: {
            user: { select: { first_name: true, last_name: true } },
          },
        },
        assignedBy: { select: { first_name: true, last_name: true } },
      },
      orderBy: { startDate: 'desc' },
    });

    return assignments.map((a) => ({
      id: a.id,
      driverId: a.driverId,
      driverName:
        [a.driver?.user?.first_name, a.driver?.user?.last_name]
          .filter(Boolean)
          .join(' ') || null,
      vehicleId: a.vehicleId,
      vehicle: a.vehicle
        ? {
            plateNumber: a.vehicle.plateNumber,
            make: a.vehicle.make,
            model: a.vehicle.model,
          }
        : null,
      weeklyPayment: a.weeklyPayment,
      startDate: a.startDate,
      endDate: a.endDate,
      status: a.status,
      assignedById: a.assignedById,
      assignedByName:
        a.assignedByName ||
        [a.assignedBy?.first_name, a.assignedBy?.last_name]
          .filter(Boolean)
          .join(' ') ||
        null,
      assignedAt: a.assignedAt,
    }));
  }

  /**
   * Assign (or reassign) a vehicle to a driver. A vehicle can only have one
   * active assignment — assigning it to a new driver ends the previous
   * assignment (marked Reassigned) and clears the vehicle's current driver.
   */
  async assignVehicleToDriver(
    admin: any,
    driverId: string,
    dto: { vehicle_id?: string; weekly_payment?: number },
  ) {
    if (!dto.vehicle_id?.trim()) {
      throw new BadRequestException('vehicle_id is required');
    }

    const driver = await this.prisma.driver.findUnique({
      where: { id: driverId },
      include: { user: true },
    });
    if (!driver) {
      throw new NotFoundException('Driver not found');
    }
    if (driver.verificationStatus !== driver_verification_status.Approved) {
      throw new BadRequestException(
        'Only approved drivers can be assigned a vehicle',
      );
    }

    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id: dto.vehicle_id },
    });
    if (!vehicle) {
      throw new NotFoundException('Vehicle not found');
    }

    const assignedByName = [admin?.firstName, admin?.lastName]
      .filter(Boolean)
      .join(' ');
    const now = new Date();

    const assignment = await this.prisma.$transaction(async (tx) => {
      // End any other active assignment this driver currently holds.
      const driverAssignments = await tx.vehicle_assignment.findMany({
        where: { driverId, status: 'Active' },
      });
      for (const a of driverAssignments) {
        await tx.vehicle_assignment.update({
          where: { id: a.id },
          data: { status: 'Ended', endDate: now },
        });
        await tx.vehicle.update({
          where: { id: a.vehicleId },
          data: { currentDriverId: null },
        });
      }

      // End the vehicle's active assignment to any other driver.
      const vehicleAssignments = await tx.vehicle_assignment.findMany({
        where: { vehicleId: vehicle.id, status: 'Active' },
      });
      for (const a of vehicleAssignments) {
        await tx.vehicle_assignment.update({
          where: { id: a.id },
          data: { status: 'Reassigned', endDate: now },
        });
      }

      const created = await tx.vehicle_assignment.create({
        data: {
          vehicleId: vehicle.id,
          driverId,
          weeklyPayment: dto.weekly_payment ?? 0,
          startDate: now,
          status: 'Active',
          assignedById: admin?.id || null,
          assignedByName: assignedByName || null,
          assignedAt: now,
        },
      });

      await tx.vehicle.update({
        where: { id: vehicle.id },
        data: { currentDriverId: driver.userId },
      });

      return created;
    });

    return this.prisma.vehicle_assignment.findUnique({
      where: { id: assignment.id },
      include: {
        vehicle: {
          select: { id: true, plateNumber: true, make: true, model: true },
        },
        driver: { include: { user: true } },
        assignedBy: { select: { first_name: true, last_name: true } },
      },
    });
  }

  private formatVerification(driver: any) {
    const profile = driver.user;
    return {
      id: driver.id,
      userId: driver.userId,
      firstName: profile?.first_name || '',
      lastName: profile?.last_name || '',
      middleName: driver.middleName,
      email: profile?.email || '',
      phoneNumber: driver.user?.phone_number || profile?.phone_number || '',
      age: driver.age,
      gender: driver.gender,
      height: driver.height,
      bloodGroup: driver.bloodGroup,
      passportPhotoUrl: driver.passportPhotoUrl,
      licenseNumber: driver.licenseNumber,
      address: driver.address,
      emergencyPhone: driver.emergencyPhone,
      emergencyContactName: driver.emergencyContactName,
      verificationStatus: driver.verificationStatus,
      onboardingSubmittedAt: driver.onboardingSubmittedAt,
      verifiedAt: driver.verifiedAt,
      rejectionReason: driver.rejectionReason,
      documents: (driver.documents || []).map((d: any) => ({
        id: d.id,
        type: d.type,
        documentNumber: d.documentNumber,
        issuingCountry: d.issuingCountry,
        fileUrl: d.fileUrl,
        status: d.status,
        rejectionReason: d.rejectionReason,
        reviewedAt: d.reviewedAt,
      })),
      contacts: (driver.contacts || []).map((c: any) => ({
        id: c.id,
        type: c.type,
        fullName: c.fullName,
        phoneNumber: c.phoneNumber,
        relationship: c.relationship,
      })),
    };
  }
}
