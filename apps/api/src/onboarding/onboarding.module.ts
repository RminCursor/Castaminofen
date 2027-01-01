import { BadRequestException, Body, Controller, Get, Inject, Injectable, Module, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ArrayUnique, IsArray, IsISO8601, IsOptional, IsString, Matches } from 'class-validator';
import { AuthModule } from '../auth/auth.module';
import { AccessTokenGuard, type AuthenticatedRequest } from '../common/guards/access-token.guard';
import { PrismaService } from '../database/prisma.service';

const MIN_AGE = 13;
const MIN_INTERESTS = 6;

class SaveOnboardingDto {
  @IsOptional() @IsISO8601({ strict: true }) dateOfBirth?: string;
  @IsOptional() @Matches(/^\+[1-9]\d{7,14}$/) phoneNumber?: string;
  @IsOptional() @IsArray() @ArrayUnique() @IsString({ each: true }) categoryIds?: string[];
}

@Injectable()
class OnboardingService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async state(userId: string) {
    const [p, categories] = await Promise.all([
      this.prisma.userProfile.findUnique({ where: { userId }, select: { onboardingCompletedAt: true, dateOfBirth: true, phoneNumber: true, interestCategoryIds: true } }),
      this.prisma.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' }, select: { id: true, name: true } })
    ]);
    const minimum = Math.min(MIN_INTERESTS, categories.length);
    const interests = (p?.interestCategoryIds ?? []).filter((id) => categories.some((c) => c.id === id));
    const step = !p?.dateOfBirth || !p.phoneNumber ? 0 : interests.length < minimum ? 1 : 2;
    return { completed: Boolean(p?.onboardingCompletedAt), step, interests, categories, minimum };
  }

  async save(userId: string, input: SaveOnboardingDto) {
    const birth = input.dateOfBirth ? new Date(input.dateOfBirth.slice(0, 10)) : undefined;
    const latest = new Date();
    latest.setUTCFullYear(latest.getUTCFullYear() - MIN_AGE);
    if (birth && (birth > latest || birth.getUTCFullYear() < 1900)) throw new BadRequestException('Invalid date of birth');
    if (input.categoryIds) {
      const { categories, minimum } = await this.state(userId);
      if (input.categoryIds.length < minimum || !input.categoryIds.every((id) => categories.some((c) => c.id === id))) throw new BadRequestException('Invalid interests');
    }
    await this.prisma.userProfile.update({ where: { userId }, data: { ...(birth && { dateOfBirth: birth }), ...(input.phoneNumber && { phoneNumber: input.phoneNumber }), ...(input.categoryIds && { interestCategoryIds: input.categoryIds }) } });
    return this.state(userId);
  }

  async recommendations(userId: string) {
    const { interests } = await this.state(userId);
    const [podcasts, subs] = await Promise.all([
      this.prisma.podcast.findMany({
        where: { status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null, categories: { some: { categoryId: { in: interests } } } },
        orderBy: [{ isFeatured: 'desc' }, { totalEpisodes: 'desc' }], take: 18,
        select: { id: true, slug: true, title: true, author: true, shortDescription: true, coverImageUrl: true }
      }),
      this.prisma.podcastSubscription.findMany({ where: { userId }, select: { podcastId: true } })
    ]);
    return podcasts.map((p) => ({ ...p, following: subs.some((s) => s.podcastId === p.id) }));
  }

  async finish(userId: string) {
    if ((await this.state(userId)).step < 2) throw new BadRequestException('Onboarding incomplete');
    await this.prisma.userProfile.update({ where: { userId }, data: { onboardingCompletedAt: new Date() } });
    return { completed: true };
  }
}

@UseGuards(AccessTokenGuard)
@Controller('onboarding')
class OnboardingController {
  constructor(@Inject(OnboardingService) private readonly onboarding: OnboardingService) {}
  @Get() state(@Req() r: AuthenticatedRequest) { return this.onboarding.state(r.auth.userId); }
  @Patch() save(@Req() r: AuthenticatedRequest, @Body() input: SaveOnboardingDto) { return this.onboarding.save(r.auth.userId, input); }
  @Get('recommendations') recommendations(@Req() r: AuthenticatedRequest) { return this.onboarding.recommendations(r.auth.userId); }
  @Post('complete') finish(@Req() r: AuthenticatedRequest) { return this.onboarding.finish(r.auth.userId); }
}

@Module({ imports: [AuthModule], controllers: [OnboardingController], providers: [OnboardingService] })
export class OnboardingModule {}
