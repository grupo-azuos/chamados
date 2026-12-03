import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '../../../lib/auth/current-user.decorator';
import { UseGuards } from '@nestjs/common';
import { GithubLinkedGuard } from '../../github-integration/github-linked.guard';
import { type RequestUser } from '../../../lib/auth/request-user.type';
import {
  CreateSoftwareScheduleEventDto,
  SoftwareScheduleEventDto,
  SoftwareScheduleOptionDto,
  SoftwareScheduleQueryDto,
  SoftwareScheduleSearchQueryDto,
  UpdateSoftwareScheduleEventDto,
} from '../dto/software-project.dto';
import { SoftwareScheduleService } from '../service/software-schedule.service';
import { ModuleContext } from '../../../lib/auth/module-context.decorator';

@ApiTags('Cronograma Semanal de Sistemas')
@ModuleContext('sistema')
@Controller('software-schedule')
@UseGuards(GithubLinkedGuard)
export class SoftwareScheduleController {
  constructor(private readonly service: SoftwareScheduleService) {}

  @Get()
  @ApiOperation({ summary: 'Lista os compromissos e janelas do cronograma semanal' })
  @ApiOkResponse({ type: [SoftwareScheduleEventDto] })
  async list(
    @CurrentUser() user: RequestUser,
    @Query() query: SoftwareScheduleQueryDto,
  ): Promise<SoftwareScheduleEventDto[]> {
    return this.service.list(user, query);
  }

  @Get('options')
  @ApiOperation({ summary: 'Busca itens ativos do cronograma para vincular em tarefas de Sistema' })
  @ApiOkResponse({ type: SoftwareScheduleOptionDto, isArray: true })
  async searchOptions(
    @CurrentUser() user: RequestUser,
    @Query() query: SoftwareScheduleSearchQueryDto,
  ): Promise<SoftwareScheduleOptionDto[]> {
    return this.service.searchOptions(user, query.search);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Abre um compromisso do cronograma por ID' })
  @ApiOkResponse({ type: SoftwareScheduleEventDto })
  @ApiNotFoundResponse({ description: 'Compromisso não encontrado.' })
  async findById(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<SoftwareScheduleEventDto> {
    return this.service.findById(user, id);
  }

  @Post()
  @ApiOperation({ summary: 'Adiciona um novo compromisso no cronograma' })
  @ApiCreatedResponse({ type: SoftwareScheduleEventDto })
  async create(
    @CurrentUser() user: RequestUser,
    @Body() body: CreateSoftwareScheduleEventDto,
  ): Promise<SoftwareScheduleEventDto> {
    return this.service.create(user, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualiza um compromisso do cronograma' })
  @ApiOkResponse({ type: SoftwareScheduleEventDto })
  async update(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateSoftwareScheduleEventDto,
  ): Promise<SoftwareScheduleEventDto> {
    return this.service.update(user, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Exclui (arquiva) um compromisso do cronograma',
    description:
      'O item sai da Agenda e fica guardado, com quem excluiu e quando. `?archived=only` na lista traz os excluídos do período; `POST :id/restore` devolve.',
  })
  @ApiNoContentResponse({ description: 'Compromisso arquivado.' })
  async remove(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    return this.service.remove(user, id);
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Desfaz a exclusão de um compromisso do cronograma' })
  @ApiOkResponse({ type: SoftwareScheduleEventDto })
  @ApiNotFoundResponse({ description: 'Compromisso não encontrado.' })
  async restore(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<SoftwareScheduleEventDto> {
    return this.service.restore(user, id);
  }
}
