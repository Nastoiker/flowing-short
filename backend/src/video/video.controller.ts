import { PageInput, parsePage } from '../catalog/application/pagination';
import { ReadFeed, InvalidFeedQuery } from '../catalog/application/read-feed';
import { JwtAuthGuard } from 'src/auth/guards/jwt.guard';
import { IdValidationpipe } from 'src/pipes/idValidation.pipe';
import * as ffmpeg from 'fluent-ffmpeg';
import {
  BadRequestException,
  ForbiddenException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseFilePipeBuilder,
  Patch,
  Post,
  Req,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { VideoByIdNotFount, VideoIdNotFoundForUpd } from './video.constants';
import { VideoModel } from './video.model';
import { createVideoDto } from './dto/create-video.dto';
import { VideoService } from './video-service';
import { FileInterceptor } from '@nestjs/platform-express';
import { path } from 'app-root-path';
import { writeFile, ensureDir } from 'fs-extra';
import { randomUUID } from 'crypto';
import { UserService } from '../user/user.service';
import { MusicService } from '../music/music.service';

// Older clients include a literal colon before the route parameter.
function routeValue(value: string) {
  return value.startsWith(':') ? value.slice(1) : value;
}

function searchInput(value: string, query: PageInput) {
  const term = value.trim();
  const page = parsePage(query);
  if (!term || !page) throw new BadRequestException('Invalid search term or pagination');
  return { term, page };
}

@Controller('Video')
export class VideoController {
  constructor(
    private readonly videoService: VideoService,
    private readonly userService: UserService,
    private readonly musicService: MusicService,
    private readonly readFeed: ReadFeed,
  ) {}
  @Get('feed')
  async feed(@Query() query: { limit?: string; offset?: string; sort?: string }) {
    try { return await this.readFeed.execute(query); }
    catch(error) { if(error instanceof InvalidFeedQuery) throw new BadRequestException(error.message); throw error; }
  }
  // @UseGuards(JwtAuthGuard)
  @UseGuards(JwtAuthGuard)
  @Post('create')
  @UseInterceptors(FileInterceptor('files', { limits: { fileSize: 50 * 1024 * 1024 } }))
  async create(
    @Req() request,
    @UploadedFile(
      new ParseFilePipeBuilder()
        .addFileTypeValidator({
          fileType: 'mp4',
        })
        .build({
          errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        }),
    )
    video: Express.Multer.File,
    @Body() dto: createVideoDto,
  ) {
    if (!video) {
      throw new BadRequestException('Please upload a video file.');
    }
    if (video.mimetype !== 'video/mp4') {
      throw new BadRequestException('Only MP4 videos are allowed.');
    }
    console.log(dto);
    dto.userId = request.user.id;
    const inputPath = video.path;
    const outputPath = `${inputPath}.mp4`;
    const UploadFolder = `${path}/uploads/videos`;
    await ensureDir(UploadFolder);
    video.originalname = `${randomUUID()}.mp4`;
    await writeFile(`${UploadFolder}/${video.originalname}`, video.buffer);
    const videopath = `${UploadFolder}/${video.originalname}`;
    // возвращаем URL конвертированного файла
    return this.videoService.createVideo(video, dto, videopath);
  }
  @Get('/search/:search')
  async getSearch(@Param('search') search: string, @Query() query: PageInput) {
    const { term, page } = searchInput(search, query);
    return this.videoService.getSearch(term, page);
  }
  @UseGuards(JwtAuthGuard)
  @Get(':id')
  async get(@Param('id', IdValidationpipe) id: string) {
    const product = await this.videoService.publicVideo(id);
    if (!product) {
      throw new NotFoundException(VideoByIdNotFount);
    }
    return product;
  }

  @Get('tag/tags')
  async getTags() {
    const tags = await this.videoService.tags({});
    if (!tags) {
      throw new NotFoundException(VideoByIdNotFount);
    }
    return tags;
  }
  @Get('report/reports')
  async getReport() {
    const tags = await this.videoService.reports();
    if (!tags) {
      throw new NotFoundException('неопределены правила жалоб');
    }
    return tags;
  }
  @Get('/found/:search')
  async FoundValue(@Param('search') search: string, @Query() query: PageInput) {
    const { term, page } = searchInput(routeValue(search), query);
    const [videos, channels, tags, musics] = await Promise.all([
      this.videoService.getSearch(term, page),
      this.userService.foundUser(term, page),
      this.videoService.searchByTagPrefix(term, page),
      this.musicService.foundMusic(term, page),
    ]);
    return { channels, videos, tags, musics };
  }
  @Get('/category/:alias')
  async getByCategoryAlias(@Param('alias') alias: string) {
    const aliasValue = routeValue(alias);
    const videos = await this.videoService.videosByCategory({
      where: { alias: aliasValue },
    });
    if (!videos) {
      return [];
    }
    return videos;
  }
  @Post('videoWatch')
  async WatchVideo(@Req() request, @Body() { videoId }: { videoId: string }) {
    const user = request.user?.id;
    const product = await this.videoService.watchVideo(user, videoId);
    if (!product) {
      throw new NotFoundException(VideoByIdNotFount);
    }

    return product;
  }

  @Get('')
  async videos() {
    const product = await this.videoService.videos({});
    if (!product) {
      throw new NotFoundException(VideoByIdNotFount);
    }
    return product;
  }
  @Get(':TagId')
  async getById(@Param('TagId', IdValidationpipe) id: string) {
    const product = await this.videoService.publicVideo(id);
    if (!product) {
      throw new NotFoundException(VideoByIdNotFount);
    }
    return product;
  }
  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  async delete(@Req() request, @Param('id', IdValidationpipe) id: string) {
    const deletedProduct = await this.videoService.deleteVideo(id, request.user.id);
    if (!deletedProduct) {
      throw new NotFoundException(VideoByIdNotFount);
    }
  }
  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  @UsePipes(new ValidationPipe({ whitelist: true }))
  async patch(
    @Req() request,
    @Param('id', IdValidationpipe) id: string,
    @Body() dto: VideoModel,
  ) {
    const existing = await this.videoService.video({ id });
    if (!existing) throw new NotFoundException();
    if (existing.userId !== request.user.id) throw new ForbiddenException();
    const UpdatedProduct = await this.videoService.updateVideo({
      where: { id },
      data: { name: dto.name, Title: dto.Title, Description: dto.Description },
    });
    if (!UpdatedProduct) {
      throw new NotFoundException(VideoIdNotFoundForUpd);
    }
    return UpdatedProduct;
  }
  @Get('tagVideo/:tagId')
  async getByTag(
    @Param('tagId', IdValidationpipe) id: string,
    @Body() dto: VideoModel,
  ) {
    const tag = routeValue(id);
    const UpdatedProduct = await this.videoService.getVideoByTag(tag);
    if (!UpdatedProduct) return [];
    return UpdatedProduct;
  }

  @Get('/comments/:videoId')
  async getCommentsVideo(@Param('videoId', IdValidationpipe) id: string) {
    const videoId = routeValue(id);
    const product = await this.videoService.commentsVideo(videoId);
    if (!product) {
      throw new NotFoundException(VideoByIdNotFount);
    }
    return product;
  }
  // @UsePipes(new ValidationPipe())
  // @HttpCode(200)
  // @Post('find')
  // async find(@Body() dto: FindVideoDto) {
  //     return this.videoService.video(dto);
  // }
}
