import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Request,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from 'src/authentication/guards/jwt-auth.guard';
import { RolesGuard } from 'src/authentication/guards/roles.guard';
import { Roles } from 'src/authentication/decorators/roles.decorator';
import { user_role } from '@prisma/client';
import { DriverService } from './driver.service';
import { SubmitDriverOnboardingDto } from './dto/submit-driver-onboarding.dto';
import { CreateWeeklyRefundDto } from './dto/create-weekly-refund.dto';
import { ReviewDriverDto } from './dto/review-driver.dto';
import { driverUploadStorage } from './storage.config';

const uploadLimits = {
  fileSize: 10 * 1024 * 1024, // 10MB
  files: 6,
};

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class DriverController {
  constructor(private readonly driverService: DriverService) {}

  // ---------------- Driver-facing endpoints ----------------

  @Post('driver/onboarding')
  @Roles(user_role.Driver)
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'passportPhoto', maxCount: 1 },
        { name: 'identityDocument', maxCount: 1 },
      ],
      { storage: driverUploadStorage, limits: uploadLimits },
    ),
  )
  submitOnboarding(
    @Request() req: any,
    @Body() dto: SubmitDriverOnboardingDto,
    @UploadedFiles()
    files: {
      passportPhoto?: Express.Multer.File[];
      identityDocument?: Express.Multer.File[];
    },
  ) {
    return this.driverService.submitOnboarding(req.user, dto, files);
  }

  @Get('driver/profile')
  @Roles(user_role.Driver)
  getProfile(@Request() req: any) {
    return this.driverService.getOnboardingProfile(req.user);
  }

  @Get('driver/dashboard')
  @Roles(user_role.Driver)
  getDashboard(@Request() req: any) {
    return this.driverService.getDashboard(req.user);
  }

  @Get('driver/refunds')
  @Roles(user_role.Driver)
  listRefunds(@Request() req: any) {
    return this.driverService.listRefunds(req.user);
  }

  @Post('driver/refunds')
  @Roles(user_role.Driver)
  createRefund(@Request() req: any, @Body() dto: CreateWeeklyRefundDto) {
    return this.driverService.createRefund(req.user, dto);
  }

  @Get('driver/repairs')
  @Roles(user_role.Driver)
  listRepairs(@Request() req: any) {
    return this.driverService.listRepairs(req.user);
  }

  @Post('driver/repairs')
  @Roles(user_role.Driver)
  @UseInterceptors(
    FileFieldsInterceptor([{ name: 'photos', maxCount: 5 }], {
      storage: driverUploadStorage,
      limits: uploadLimits,
    }),
  )
  reportFault(
    @Request() req: any,
    @Body()
    dto: { issue_category: string; description: string; vehicle_id?: string },
    @UploadedFiles() files: { photos?: Express.Multer.File[] },
  ) {
    return this.driverService.reportFault(req.user, dto, files?.photos || []);
  }

  // ---------------- Admin verification endpoints ----------------

  @Get('admin/drivers')
  @Roles(user_role.Admin_L1, user_role.Admin_L2, user_role.Super_Admin)
  listVerifications(@Query('status') status?: string) {
    return this.driverService.listDriverVerifications(status);
  }

  @Get('admin/drivers/:driverId')
  @Roles(user_role.Admin_L1, user_role.Admin_L2, user_role.Super_Admin)
  getVerification(@Request() _req: any) {
    return this.driverService.getDriverVerification(_req.params.driverId);
  }

  @Post('admin/drivers/:driverId/review')
  @Roles(user_role.Admin_L1, user_role.Admin_L2, user_role.Super_Admin)
  reviewDriver(@Request() req: any, @Body() dto: ReviewDriverDto) {
    return this.driverService.reviewDriver(
      req.params.driverId,
      req.user,
      dto.action,
      dto.reason,
    );
  }

  @Get('admin/driver-reports')
  @Roles(user_role.Admin_L1, user_role.Admin_L2, user_role.Super_Admin)
  listDriverReports() {
    return this.driverService.listDriverReports();
  }

  @Post('admin/weekly-payments/:id/confirm')
  @Roles(user_role.Admin_L1, user_role.Admin_L2, user_role.Super_Admin)
  confirmWeeklyPayment(@Request() req: any, @Param('id') id: string) {
    return this.driverService.confirmWeeklyPayment(id, req.user);
  }

  @Post('admin/weekly-payments/:id/dispute')
  @Roles(user_role.Admin_L1, user_role.Admin_L2, user_role.Super_Admin)
  disputeWeeklyPayment(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: { reason?: string },
  ) {
    return this.driverService.disputeWeeklyPayment(id, req.user, dto?.reason);
  }

  @Get('admin/vehicle-assignments')
  @Roles(user_role.Admin_L1, user_role.Admin_L2, user_role.Super_Admin)
  listVehicleAssignments() {
    return this.driverService.listVehicleAssignments();
  }

  @Get('admin/drivers/:driverId/assignments')
  @Roles(user_role.Admin_L1, user_role.Admin_L2, user_role.Super_Admin)
  listDriverAssignments(@Param('driverId') driverId: string) {
    return this.driverService.listDriverAssignments(driverId);
  }

  @Post('admin/drivers/:driverId/assign-vehicle')
  @Roles(user_role.Admin_L1, user_role.Admin_L2, user_role.Super_Admin)
  assignVehicle(
    @Request() req: any,
    @Param('driverId') driverId: string,
    @Body() dto: { vehicle_id?: string; weekly_payment?: number },
  ) {
    return this.driverService.assignVehicleToDriver(req.user, driverId, dto);
  }
}
