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
  ApiAcceptedResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '../../../lib/auth/current-user.decorator';
import { type RequestUser } from '../../../lib/auth/request-user.type';
import {
  CreateSoftwareProjectDeliverableDto,
  CreateSoftwareProjectDto,
  CreateSoftwareProjectStatusDto,
  ProjectMapDto,
  ProjectMapQueryDto,
  SoftwareDeliverableSearchQueryDto,
  SoftwareProjectDeliverableDto,
  SoftwareProjectDeliverableOptionPageDto,
  SoftwareProjectDto,
  SoftwareProjectListQueryDto,
  SoftwareProjectListResponseDto,
  SoftwareProjectStatusOptionDto,
  UpdateSoftwareProjectDeliverableDto,
  UpdateSoftwareProjectDto,
} from '../dto/software-project.dto';
import {
  type GithubSyncAllStatus,
  SoftwareProjectsService,
} from '../service/software-projects.service';
import { UseGuards } from '@nestjs/common';
import { GithubLinkedGuard } from '../../github-integration/github-linked.guard';
import { ModuleContext, ReadOnlyAction } from '../../../lib/auth/module-context.decorator';

@ApiTags('Sistemas e Projetos de Software')
@ModuleContext('sistema')
@Controller('software-projects')
@UseGuards(GithubLinkedGuard)
export class SoftwareProjectsController {
  constructor(private readonly service: SoftwareProjectsService) {}

  @Get()
  @ApiOperation({ summary: 'Lista os sistemas de software cadastrados' })
  @ApiOkResponse({ type: SoftwareProjectListResponseDto })
  async list(
    @CurrentUser() user: RequestUser,
    @Query() query: SoftwareProjectListQueryDto,
  ): Promise<SoftwareProjectListResponseDto> {
    return this.service.list(user, query);
  }

  @Get('map')
  @ApiOperation({
    summary: 'O mapa dos projetos',
    description:
      'Cada sistema (os de `ids`, ou todos os em uso) com as issues, os PRs, os merges, as releases, os chamados, as tarefas e o git graph (commits e branches). `from`/`to` recortam o período e `personId` a pessoa. Do que já fechou vêm só os mais recentes de cada tipo.',
  })
  @ApiOkResponse({ type: ProjectMapDto })
  async map(
    @CurrentUser() user: RequestUser,
    @Query() query: ProjectMapQueryDto,
  ): Promise<ProjectMapDto> {
    return this.service.map(user, query);
  }

  @Get('statuses')
  @ApiOperation({ summary: 'Lista as situações cadastradas e já usadas pelos sistemas' })
  @ApiOkResponse({ type: SoftwareProjectStatusOptionDto, isArray: true })
  async statusOptions(@CurrentUser() user: RequestUser): Promise<SoftwareProjectStatusOptionDto[]> {
    return this.service.statusOptions(user);
  }

  @Post('statuses')
  @ApiOperation({ summary: 'Cadastra uma situação pela busca do campo, sem duplicar nomes' })
  @ApiCreatedResponse({ type: SoftwareProjectStatusOptionDto })
  async registerStatus(@CurrentUser() user: RequestUser, @Body() body: CreateSoftwareProjectStatusDto): Promise<SoftwareProjectStatusOptionDto> {
    return this.service.registerStatus(user, body.name);
  }

  @Get('deliverables')
  @ApiOperation({ summary: 'Busca entregas em uso em todos os sistemas para vincular em tarefas' })
  @ApiOkResponse({ type: SoftwareProjectDeliverableOptionPageDto })
  async searchDeliverables(
    @CurrentUser() user: RequestUser,
    @Query() query: SoftwareDeliverableSearchQueryDto,
  ): Promise<SoftwareProjectDeliverableOptionPageDto> {
    return this.service.searchDeliverables(user, query);
  }

  @Get('sync-github')
  @ApiOperation({
    summary: 'Como está a rodada do "Sincronizar todos"',
    description:
      'A tela pergunta aqui depois do clique, até `isRunning` voltar a falso; então `result` traz o resumo (ou `error`, se a rodada inteira falhou).',
  })
  @ApiOkResponse()
  syncAllGithubStatus(@CurrentUser() user: RequestUser): GithubSyncAllStatus {
    return this.service.syncAllGithubStatus(user);
  }

  @Get(':id/deliverables')
  @ApiOperation({ summary: 'Lista as entregas e prazos cadastrados em um sistema' })
  @ApiOkResponse({ type: SoftwareProjectDeliverableDto, isArray: true })
  @ApiNotFoundResponse({ description: 'Sistema não encontrado.' })
  async listDeliverables(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<SoftwareProjectDeliverableDto[]> {
    return this.service.listDeliverables(user, id);
  }

  @Post(':id/deliverables')
  @ApiOperation({ summary: 'Cadastra uma entrega com prazo e responsável em um sistema' })
  @ApiCreatedResponse({ type: SoftwareProjectDeliverableDto })
  @ApiNotFoundResponse({ description: 'Sistema não encontrado.' })
  async createDeliverable(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: CreateSoftwareProjectDeliverableDto,
  ): Promise<SoftwareProjectDeliverableDto> {
    return this.service.createDeliverable(user, id, body);
  }

  @Patch(':id/deliverables/:deliverableId')
  @ApiOperation({ summary: 'Atualiza situação, prazo, responsável ou dados de uma entrega' })
  @ApiOkResponse({ type: SoftwareProjectDeliverableDto })
  @ApiNotFoundResponse({ description: 'Sistema ou entrega não encontrado.' })
  async updateDeliverable(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('deliverableId', ParseIntPipe) deliverableId: number,
    @Body() body: UpdateSoftwareProjectDeliverableDto,
  ): Promise<SoftwareProjectDeliverableDto> {
    return this.service.updateDeliverable(user, id, deliverableId, body);
  }

  @Delete(':id/deliverables/:deliverableId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove (arquiva) uma entrega de um sistema' })
  @ApiNoContentResponse({ description: 'Entrega removida.' })
  @ApiNotFoundResponse({ description: 'Sistema ou entrega não encontrado.' })
  async removeDeliverable(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('deliverableId', ParseIntPipe) deliverableId: number,
  ): Promise<void> {
    return this.service.removeDeliverable(user, id, deliverableId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Abre um sistema de software por ID' })
  @ApiOkResponse({ type: SoftwareProjectDto })
  @ApiNotFoundResponse({ description: 'Sistema não encontrado.' })
  async findById(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<SoftwareProjectDto> {
    return this.service.findById(user, id);
  }

  @Post()
  @ApiOperation({ summary: 'Cadastra um novo sistema de software' })
  @ApiCreatedResponse({ type: SoftwareProjectDto })
  async create(
    @CurrentUser() user: RequestUser,
    @Body() body: CreateSoftwareProjectDto,
  ): Promise<SoftwareProjectDto> {
    return this.service.create(user, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualiza um sistema de software existente' })
  @ApiOkResponse({ type: SoftwareProjectDto })
  async update(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateSoftwareProjectDto,
  ): Promise<SoftwareProjectDto> {
    return this.service.update(user, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Exclui (arquiva) um sistema de software',
    description:
      'O sistema sai das listas, com a linha do tempo, a Agenda e os chamados guardados. `?archived=only` na lista traz os excluídos; `POST :id/restore` devolve.',
  })
  @ApiNoContentResponse({ description: 'Sistema arquivado.' })
  async remove(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    return this.service.remove(user, id);
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Desfaz a exclusão de um sistema de software' })
  @ApiOkResponse({ type: SoftwareProjectDto })
  @ApiNotFoundResponse({ description: 'Sistema não encontrado.' })
  async restore(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<SoftwareProjectDto> {
    return this.service.restore(user, id);
  }

  @Post('sync-github')
  @ReadOnlyAction()
  @ApiOperation({
    summary: 'Sincroniza PRs e issues de TODOS os sistemas com o GitHub',
    description:
      'Para quem tem a conta do GitHub vinculada, em qualquer papel do módulo Sistema. Busca o histórico inteiro de cada repositório, o que leva minutos: responde 202 na hora e a rodada segue no servidor — o andamento sai em `GET sync-github`. Um sistema que falhar não impede os outros, e o resumo lista quais ficaram para trás. Clicar de novo durante a rodada não abre outra. A mesma sincronização roda sozinha toda meia-noite (Brasília), olhando só as últimas 48 horas.',
  })
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiAcceptedResponse()
  async syncAllGithub(@CurrentUser() user: RequestUser): Promise<GithubSyncAllStatus> {
    return this.service.syncAllGithub(user);
  }

  @Post(':id/sync-github')
  @ReadOnlyAction()
  @ApiOperation({
    summary: 'Sincroniza PRs, issues e merges do GitHub com a timeline do projeto',
    description: 'Para quem tem a conta do GitHub vinculada, em qualquer papel do módulo Sistema.',
  })
  @ApiOkResponse()
  async syncGithub(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<{ synced: number; message: string }> {
    return this.service.syncGithubPrs(user, id);
  }
}
