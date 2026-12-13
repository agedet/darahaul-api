import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'src/database/prisma.service';
import { toPublicUrl } from 'src/driver/storage.config';

const FAULTY_STATUSES = new Set([
  'Fault_Reported',
  'Under_Diagnosis',
  'Awaiting_Approval',
]);
const SHOP_STATUSES = new Set(['At_Repair_Shop', 'Repair_In_Progress']);

/** Map the vehicle_status enum + assignment state to the fleet UI status. */
const fleetStatus = (v: {
  status: string;
  currentDriverId: string | null;
}): 'available' | 'assigned' | 'faulty' | 'in_repair' => {
  if (FAULTY_STATUSES.has(v.status)) return 'faulty';
  if (SHOP_STATUSES.has(v.status)) return 'in_repair';
  if (v.currentDriverId) return 'assigned';
  return 'available';
};

const vehicleInclude = {
  currentDriver: {
    select: { first_name: true, last_name: true },
  },
  assignments: {
    where: { status: 'Active' as const },
    include: {
      driver: {
        include: {
          user: { select: { first_name: true, last_name: true } },
        },
      },
    },
    take: 1,
  },
};

type VehicleWithRelations = Prisma.vehicleGetPayload<{
  include: typeof vehicleInclude;
}>;

const parseIntOrNull = (value?: string): number | null => {
  if (value === undefined || value === '') return null;
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? null : n;
};

const parseFloatOrNull = (value?: string): Prisma.Decimal | null => {
  if (value === undefined || value === '') return null;
  const n = parseFloat(value);
  return Number.isNaN(n) ? null : new Prisma.Decimal(n);
};

const parseDateOrNull = (value?: string): Date | null => {
  if (value === undefined || value === '') return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

@Injectable()
export class VehiclesService {
  constructor(private readonly prisma: PrismaService) {}

  private formatVehicle(v: VehicleWithRelations) {
    const active = v.assignments[0];
    const driverName = active?.driver?.user
      ? [active.driver.user.first_name, active.driver.user.last_name]
          .filter(Boolean)
          .join(' ')
      : null;

    return {
      id: v.id,
      name: v.name ?? `${v.make} ${v.model}`,
      category: v.category ?? '',
      description: v.description ?? '',
      make: v.make,
      model: v.model,
      year: v.year,
      color: v.color,
      plateNumber: v.plateNumber,
      images: v.images ?? [],
      status: fleetStatus(v),
      vehicleStatus: v.status,
      ownershipType: v.ownershipType,
      currentMileage: v.currentMileage,
      purchasePrice: v.purchasePrice,
      insuranceExpiry: v.insuranceExpiry,
      roadworthinessExpiry: v.roadworthinessExpiry,
      currentDriverId: v.currentDriverId,
      currentDriverName:
        driverName ||
        [v.currentDriver?.first_name, v.currentDriver?.last_name]
          .filter(Boolean)
          .join(' ') ||
        null,
      activeAssignment: active
        ? {
            id: active.id,
            driverId: active.driverId,
            weeklyPayment: active.weeklyPayment,
            startDate: active.startDate,
            assignedByName: active.assignedByName,
            assignedAt: active.assignedAt,
          }
        : null,
      createdAt: v.createdAt,
      updatedAt: v.updatedAt,
    };
  }

  async list() {
    const vehicles = await this.prisma.vehicle.findMany({
      include: vehicleInclude,
      orderBy: { createdAt: 'desc' },
    });
    return vehicles.map((v) => this.formatVehicle(v));
  }

  async getById(id: string) {
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id },
      include: vehicleInclude,
    });
    if (!vehicle) {
      throw new NotFoundException('Vehicle not found');
    }
    return this.formatVehicle(vehicle);
  }

  async create(
    dto: Record<string, string | undefined>,
    files: Express.Multer.File[] = [],
  ) {
    const { plateNumber, make, model } = dto;
    if (!plateNumber?.trim() || !make?.trim() || !model?.trim()) {
      throw new BadRequestException(
        'Plate number, make and model are required',
      );
    }

    const images = files.map((f) => toPublicUrl(f)).filter(Boolean) as string[];

    try {
      const vehicle = await this.prisma.vehicle.create({
        data: {
          name: dto.name?.trim() || null,
          category: dto.category?.trim() || null,
          description: dto.description?.trim() || null,
          images,
          plateNumber: plateNumber.trim(),
          make: make.trim(),
          model: model.trim(),
          year: parseIntOrNull(dto.year),
          color: dto.color?.trim() || null,
          ownershipType: dto.ownershipType?.trim() || 'COMPANY_OWNED',
          currentMileage: parseIntOrNull(dto.currentMileage) ?? 0,
          purchasePrice: parseFloatOrNull(dto.purchasePrice),
          insuranceExpiry: parseDateOrNull(dto.insuranceExpiry),
          roadworthinessExpiry: parseDateOrNull(dto.roadworthinessExpiry),
        },
        include: vehicleInclude,
      });
      return this.formatVehicle(vehicle);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('A vehicle with this plate number exists');
      }
      throw error;
    }
  }

  async update(
    id: string,
    dto: Record<string, string | undefined>,
    files: Express.Multer.File[] = [],
    existingImages: string[] = [],
  ) {
    const existing = await this.prisma.vehicle.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Vehicle not found');
    }

    const data: Prisma.vehicleUpdateInput = {};
    const setIfProvided = (
      key: keyof typeof data,
      value: string | undefined,
    ) => {
      if (value === undefined) return;
      (data as Record<string, unknown>)[key] = value === '' ? null : value;
    };

    setIfProvided('name', dto.name?.trim());
    setIfProvided('category', dto.category?.trim());
    setIfProvided('description', dto.description?.trim());
    setIfProvided('color', dto.color?.trim());
    setIfProvided('ownershipType', dto.ownershipType?.trim());

    if (dto.plateNumber !== undefined && dto.plateNumber.trim()) {
      data.plateNumber = dto.plateNumber.trim();
    }
    if (dto.make !== undefined && dto.make.trim()) {
      data.make = dto.make.trim();
    }
    if (dto.model !== undefined && dto.model.trim()) {
      data.model = dto.model.trim();
    }
    if (dto.year !== undefined) data.year = parseIntOrNull(dto.year);
    if (dto.currentMileage !== undefined) {
      data.currentMileage = parseIntOrNull(dto.currentMileage) ?? 0;
    }
    if (dto.purchasePrice !== undefined) {
      data.purchasePrice = parseFloatOrNull(dto.purchasePrice);
    }
    if (dto.insuranceExpiry !== undefined) {
      data.insuranceExpiry = parseDateOrNull(dto.insuranceExpiry);
    }
    if (dto.roadworthinessExpiry !== undefined) {
      data.roadworthinessExpiry = parseDateOrNull(dto.roadworthinessExpiry);
    }

    const newImageUrls = files
      .map((f) => toPublicUrl(f))
      .filter(Boolean) as string[];
    if (files.length > 0 || dto.existingImages !== undefined) {
      data.images = [...existingImages, ...newImageUrls];
    }

    try {
      const vehicle = await this.prisma.vehicle.update({
        where: { id },
        data,
        include: vehicleInclude,
      });
      return this.formatVehicle(vehicle);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('A vehicle with this plate number exists');
      }
      throw error;
    }
  }

  async remove(id: string) {
    const existing = await this.prisma.vehicle.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Vehicle not found');
    }
    try {
      await this.prisma.vehicle.delete({ where: { id } });
      return { message: 'Vehicle deleted' };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new ConflictException(
          'Cannot delete a vehicle that has assignments or records',
        );
      }
      throw error;
    }
  }
}
