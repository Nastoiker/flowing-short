import { Prisma } from '@prisma/client';
export const publicVideoWhere: Prisma.VideoWhereInput = { isActive: true, authorVideo: { isActive: true } };
