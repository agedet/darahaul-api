import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from 'src/authentication/guards/jwt-auth.guard';
import { RolesGuard } from 'src/authentication/guards/roles.guard';
import { Roles } from 'src/authentication/decorators/roles.decorator';
import { user_role } from '@prisma/client';
import { VehiclesService } from './vehicles.service';
import { driverUploadStorage } from 'src/driver/storage.config';

const ADMIN_ROLES = [
  user_role.Admin_L1,
  user_role.Admin_L2,
  user_role.Super_Admin,
];

const vehicleUpload = FileFieldsInterceptor([{ name: 'images', maxCount: 6 }], {
  storage: driverUploadStorage,
  limits: { fileSize: 5 * 1024 * 1024, files: 6 },
});

const parseExistingImages = (raw?: string): string[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((u): u is string => typeof u === 'string')
      : [];
  } catch {
    return [];
  }
};

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin/vehicles')
export class VehiclesController {
  constructor(private readonly vehiclesService: VehiclesService) {}

  @Get()
  @Roles(...ADMIN_ROLES)
  list() {
    return this.vehiclesService.list();
  }

  @Post()
  @Roles(...ADMIN_ROLES)
  @UseInterceptors(vehicleUpload)
  create(
    @Body() body: Record<string, string>,
    @UploadedFiles() files: { images?: Express.Multer.File[] },
  ) {
    return this.vehiclesService.create(body, files?.images || []);
  }

  @Get(':id')
  @Roles(...ADMIN_ROLES)
  getById(@Param('id') id: string) {
    return this.vehiclesService.getById(id);
  }

  @Patch(':id')
  @Roles(...ADMIN_ROLES)
  @UseInterceptors(vehicleUpload)
  update(
    @Param('id') id: string,
    @Body() body: Record<string, string>,
    @UploadedFiles() files: { images?: Express.Multer.File[] },
  ) {
    const { existingImages, ...dto } = body;
    return this.vehiclesService.update(
      id,
      dto,
      files?.images || [],
      parseExistingImages(existingImages),
    );
  }

  @Delete(':id')
  @Roles(...ADMIN_ROLES)
  remove(@Param('id') id: string) {
    return this.vehiclesService.remove(id);
  }
}
