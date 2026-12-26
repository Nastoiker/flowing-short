import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  CreateCategoryDto,
  createFirstCategoryDto,
  createSecondCategoryDto,
} from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { PrismaService } from '../prisma/prisma-service';

@Injectable()
export class CategoryService {
  constructor(private readonly prismaService: PrismaService) {}
  async categories() {
    return this.prismaService.firstLevelCategory.findMany({
      where: {},
      include: {
        secondLevelCategory: true,
      },
    });
  }
  async createFirstCategory(firstLevelCategory: createFirstCategoryDto) {
    return this.prismaService.firstLevelCategory.create({
      data: firstLevelCategory,
    });
  }

  async deleteSecondCategory(id: string) {
    if (!id?.trim()) throw new BadRequestException('Category id is required');
    // Both relations cascade in SQLite. Check and delete in the same statement.
    const result = await this.prismaService.secondLevelCategory.deleteMany({
      where: { id, videos: { none: {} } },
    });
    if (result.count) return { id };
    if (await this.prismaService.secondLevelCategory.findUnique({ where: { id } }))
      throw new ConflictException('Move videos before deleting this category');
    throw new NotFoundException('Category not found');
  }
  async deleteFirstCategory(id: string) {
    if (typeof id !== 'string' || !id.trim()) throw new BadRequestException('Category id is required');
    const result = await this.prismaService.firstLevelCategory.deleteMany({
      where: { id, secondLevelCategory: { none: {} } },
    });
    if (result.count) return { id };
    if (await this.prismaService.firstLevelCategory.findUnique({ where: { id } }))
      throw new ConflictException('Move subcategories before deleting this category');
    throw new NotFoundException('Category not found');
  }

  async createSecondCategory(createSecondCategory: createSecondCategoryDto) {
    return this.prismaService.secondLevelCategory.create({
      data: createSecondCategory,
    });
  }
}
