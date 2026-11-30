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
  Put,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { type TicketArea } from '@template/shared/domain/ticket-catalog.util';
import { type Response } from 'express';

import { CurrentUser } from '../../../lib/auth/current-user.decorator';
import { type RequestUser } from '../../../lib/auth/request-user.type';
import {
  AddTicketAreaDto,
  AddTicketRelationDto,
  CreateTicketDto,
  CreateTicketProblemTypeDto,
  MyTicketDto,
  OpenedTicketDto,
  PublicTicketDto,
  RequesterDefaultsDto,
  TicketAssigneeOptionDto,
  TicketAssigneeOptionsQueryDto,
  TicketTeamOptionsQueryDto,
  TicketDashboardQueryDto,
  TicketDto,
  TicketInviteDto,
  TicketListQueryDto,
  TicketListResponseDto,
  TicketNoticeDto,
  TicketPeopleDto,
  TicketPersonDto,
  TicketRelationDto,
  TicketProblemTypeOptionDto,
  TicketProblemTypeOptionsQueryDto,
  TicketReportQueryDto,
  UpdateTicketComputersDto,
  UpdateTicketDto,
  UpdateTicketWatchersDto,
  WhatsappNoticeDto,
} from '../dto/ticket.dto';
import { UploadRequestDto, UploadTicketDto } from '../dto/ticket-attachment.dto';
import { TicketStockOptionDto, TicketStockOptionsQueryDto } from '../dto/ticket-stock-item.dto';
import { SkipHistory } from '../../history/interceptor/skip-history.decorator';
import { TicketRelationsService } from '../service/ticket-relations.service';
import { type TicketDashboard, TicketsService } from '../service/tickets.service';
import { AnyModule } from '../../../lib/auth/module-context.decorator';

/**
 * O controller só recebe e entrega. Nenhuma regra aqui: ela vive no service.
 *
 * Nenhuma rota é pública: abrir chamado e consultar exigem login pelo admin-console, e o
 * chamado fica ligado a quem abriu. Qualquer pessoa com acesso ao sistema abre — mesmo sem
 * módulo nenhum —, e por isso o controller é `@AnyModule()`: quem decide até onde cada um vai
 * é o service.
 *
 * Não há `@Delete` de chamado: ele não se apaga. O que sai da fila sai por estágio, e o
 * estágio só muda por um histórico (ver `TicketHistoriesController`).
 *
 * Swagger é obrigatório (CONTRIBUTING §8): todo endpoint tem `@ApiOperation` e o tipo de
 * resposta. A documentação fica em http://localhost:3005/docs.
 */
@ApiTags('Chamados')
@AnyModule()
@Controller('tickets')
export class TicketsController {
  constructor(
    private readonly service: TicketsService,
    private readonly relationsService: TicketRelationsService,
  ) {}

  @Post('upload-url')
  @SkipHistory()
  @ApiOperation({
    summary: 'Pede o link para enviar um arquivo do chamado que vai ser aberto',
    description:
      'O print ou um anexo vai do navegador DIRETO para o storage, por este link (PUT, assinado, vale 5 minutos), para a área temporária. Depois, `POST /tickets` leva a `storageKey` em `screenshot` ou `attachments`. O que não for usado em 24 horas é apagado.',
  })
  @ApiCreatedResponse({ type: UploadTicketDto })
  @ApiBadRequestResponse({ description: 'O arquivo está fora do formato ou do tamanho aceito.' })
  async createUploadUrl(@Body() body: UploadRequestDto): Promise<UploadTicketDto> {
    return this.service.createUploadTicket(body);
  }

  @Post()
  @ApiOperation({
    summary: 'Abre um chamado',
    description:
      'Qualquer pessoa logada abre. O chamado fica ligado a ela pelo id do admin-console, e o nome é o da identidade — o `requesterName` do corpo é ignorado. Os arquivos já foram enviados pelo link de `POST /tickets/upload-url`: o print vai em `screenshot` e os demais anexos em `attachments`, cada um com a `storageKey` e o nome. O servidor confere o arquivo de verdade — PDF, Word, Excel, PNG/JPG e MP4, cada formato com o teto dele. A situação e o responsável não são aceitos no corpo: todo chamado nasce aberto e sem responsável.',
  })
  @ApiBody({ type: CreateTicketDto })
  @ApiCreatedResponse({ type: OpenedTicketDto })
  @ApiNotFoundResponse({ description: 'Algum arquivo não chegou ao armazenamento.' })
  @ApiUnprocessableEntityResponse({
    description: 'Algum campo está fora do contrato, ou o print não é uma imagem aceita.',
  })
  async create(
    @CurrentUser() user: RequestUser,
    @Body() body: CreateTicketDto,
  ): Promise<OpenedTicketDto> {
    return this.service.create(body, {
      requester: { id: user.id, email: user.email, name: user.name },
    });
  }

  @Get('mine')
  @ApiOperation({
    summary: 'Meus chamados',
    description:
      'Os chamados que a pessoa logada abriu, mais recentes primeiro (até 50). O detalhe de cada um sai pela consulta do número.',
  })
  @ApiOkResponse({ type: [MyTicketDto] })
  async listMine(@CurrentUser() user: RequestUser): Promise<MyTicketDto[]> {
    return this.service.listMine(user);
  }

  @Get('requester-defaults')
  @ApiOperation({
    summary: 'O que o formulário de abrir chamado já traz preenchido',
    description:
      'Nome e e-mail da pessoa logada (o nome não se muda) e o telefone do último chamado dela. O perfil do admin-console a tela lê direto de lá.',
  })
  @ApiOkResponse({ type: RequesterDefaultsDto })
  async requesterDefaults(@CurrentUser() user: RequestUser): Promise<RequesterDefaultsDto> {
    return this.service.requesterDefaults(user);
  }

  @Get('system-project-options')
  @ApiOperation({ summary: 'Lista os sistemas disponíveis para abrir chamado' })
  @ApiOkResponse({
    schema: {
      type: 'array',
      items: { type: 'object', properties: { id: { type: 'integer' }, name: { type: 'string' } } },
    },
  })
  async listSystemProjectOptions(): Promise<{ id: number; name: string }[]> {
    return this.service.listSystemProjectOptions();
  }

  @Get('problem-type-options')
  @ApiOperation({
    summary: 'Lista os tipos de problema de uma área',
    description:
      'A lista fixa da área mais os tipos cadastrados na hora. Tipo novo não tem rota própria: nasce quando um chamado é salvo com um nome que não está na lista (abrindo ou corrigindo os dados).',
  })
  @ApiOkResponse({ type: [TicketProblemTypeOptionDto] })
  async listProblemTypeOptions(
    @Query() query: TicketProblemTypeOptionsQueryDto,
  ): Promise<TicketProblemTypeOptionDto[]> {
    return this.service.listProblemTypeOptions(query.area);
  }

  @Post('problem-types')
  @ApiOperation({
    summary: 'Cadastra um tipo de problema na hora',
    description:
      'Pela busca do campo de tipo, quando o que a pessoa procura não está na lista. Grava na hora e devolve a opção, que passa a aparecer para todos daquela área. Nome que já existe (fixo ou cadastrado, sem diferença de maiúscula) não duplica: volta a opção existente.',
  })
  @ApiBody({ type: CreateTicketProblemTypeDto })
  @ApiCreatedResponse({ type: TicketProblemTypeOptionDto })
  @ApiUnprocessableEntityResponse({ description: 'Nome vazio, longo demais ou de outra área.' })
  async registerProblemType(
    @CurrentUser() user: RequestUser,
    @Body() body: CreateTicketProblemTypeDto,
  ): Promise<TicketProblemTypeOptionDto> {
    return this.service.registerProblemType(user, body);
  }

  @Get('stock-options')
  @ApiOperation({
    summary: 'Lista os itens de um depósito que podem entrar num chamado',
    description:
      'Peças da TI (`parts`) ou produtos da Manutenção (`inventory`), com quanto ainda sobra para sair — o saldo menos o que outros chamados abertos já reservaram.',
  })
  @ApiOkResponse({ type: [TicketStockOptionDto] })
  async listStockOptions(
    @CurrentUser() user: RequestUser,
    @Query() query: TicketStockOptionsQueryDto,
  ): Promise<TicketStockOptionDto[]> {
    return this.service.listStockOptions(user, query.source);
  }

  @Get('assignee-options')
  @ApiOperation({
    summary: 'Lista quem pode ser o responsável por um chamado de uma área',
    description:
      'Os admins daquela área, mais os super admins. Só o nome e o id: é o que o formulário público precisa para a pessoa escolher com quem quer falar.',
  })
  @ApiOkResponse({ type: [TicketAssigneeOptionDto] })
  async listAssigneeOptions(
    @Query() query: TicketAssigneeOptionsQueryDto,
  ): Promise<TicketAssigneeOptionDto[]> {
    return this.service.listAssigneeOptions(query.area);
  }

  @Get('staff-options')
  @ApiOperation({
    summary: 'Lista a equipe do sistema',
    description:
      'Gestores e administradores com algum módulo, e os super-admins — quem pode ter feito um serviço (o "Quem fez" da manutenção). O usuário comum não aparece: ele só abre chamado.',
  })
  @ApiOkResponse({ type: [TicketAssigneeOptionDto] })
  async listStaffOptions(): Promise<TicketAssigneeOptionDto[]> {
    return this.service.listStaffOptions();
  }

  @Get('team-options')
  @ApiOperation({
    summary: 'Lista quem tem acesso a um módulo do sistema',
    description:
      'Com `area`, quem tem aquele módulo liberado (em qualquer papel), mais os super-admins; sem ela, quem tem algum módulo. É a lista do "Responsável" e dos "Participantes" da tarefa e do filtro de responsável — e não o diretório inteiro do admin-console.',
  })
  @ApiOkResponse({ type: [TicketAssigneeOptionDto] })
  async listTeamOptions(@Query() query: TicketTeamOptionsQueryDto): Promise<TicketAssigneeOptionDto[]> {
    return this.service.listTeamOptions(query.area);
  }

  @Get('people-directory')
  @ApiOperation({
    summary: 'Lista o diretório de rostos',
    description:
      'Todas as pessoas do admin-console com a foto, para o rosto de qualquer tela achar a foto pelo id ou pelo nome.',
  })
  @ApiOkResponse({ type: [TicketPersonDto] })
  async listPeopleDirectory(): Promise<TicketPersonDto[]> {
    return this.service.listPeopleDirectory();
  }

  @Get('people-options')
  @ApiOperation({
    summary: 'Lista as pessoas que podem ser vinculadas a um chamado',
    description:
      'Todas as pessoas ativas do admin-console, só nome e id. Vinculada, a pessoa vê o chamado em "Meus chamados", responde, anexa e reabre — como quem abriu.',
  })
  @ApiOkResponse({ type: [TicketPersonDto] })
  async listPeopleOptions(): Promise<TicketPersonDto[]> {
    return this.service.listPeopleOptions();
  }

  @Get('access/:token')
  @ApiOperation({
    summary: 'Consulta um chamado pelo link assinado',
    description:
      'O link de consulta é o que vai nas mensagens de WhatsApp de um chamado. Abre direto aquele chamado, com os mesmos campos da consulta por protocolo. Link alterado: 404.',
  })
  @ApiOkResponse({ type: PublicTicketDto })
  @ApiNotFoundResponse({ description: 'Chamado não encontrado.' })
  async findByAccessToken(
    @CurrentUser() user: RequestUser,
    @Param('token') token: string,
  ): Promise<PublicTicketDto> {
    return this.service.findByAccessToken(user, token);
  }

  @Get('invites/:token')
  @ApiOperation({
    summary: 'Lê um convite de chamado',
    description:
      'O convite é o link assinado que o bot de WhatsApp manda a quem escreve `/chamado`. Devolve o responsável, as áreas que ele atende e o telefone de quem escreveu, para o formulário abrir preenchido. Link forjado ou vencido: 404.',
  })
  @ApiOkResponse({ type: TicketInviteDto })
  @ApiNotFoundResponse({ description: 'O link não vale mais.' })
  async readInvite(@Param('token') token: string): Promise<TicketInviteDto> {
    return this.service.readInvite(token);
  }

  @Get('protocol/:protocol')
  @ApiOperation({
    summary: 'Consulta um chamado pelo número',
    description:
      'Devolve UM chamado, com menos campos que o painel: telefone e responsável ficam de fora, e da linha do tempo só saem os históricos marcados como visíveis para quem abriu. Aceita `CH-0007`, `ch 7` ou `7`.',
  })
  @ApiOkResponse({ type: PublicTicketDto })
  @ApiNotFoundResponse({ description: 'Chamado não encontrado.' })
  async findByProtocol(
    @CurrentUser() user: RequestUser,
    @Param('protocol') protocol: string,
  ): Promise<PublicTicketDto> {
    return this.service.findByProtocol(user, protocol);
  }

  /* Vem ANTES de `:id`, pelo mesmo motivo de `dashboard` e `export`. */
  @Get('areas/mine')
  @ApiOperation({
    summary: 'As áreas que esta pessoa atende',
    description:
      'Infra, Sistema e/ou Manutenção — só as que a pessoa tem cargo. Alimenta o seletor de contexto do menu (#13). Administrador enxerga as três sempre.',
  })
  @ApiOkResponse({ description: 'Lista de áreas, de zero a três.' })
  async myAreas(@CurrentUser() user: RequestUser): Promise<TicketArea[]> {
    return this.service.myAreas(user);
  }

  /* Vem ANTES de `:id`: declarada depois, o Nest leria "dashboard" como se fosse um número. */
  @Get('dashboard')
  @ApiOperation({
    summary: 'Indicadores dos chamados',
    description:
      'Calculados sobre todos os chamados, não só sobre a página aberta: tempo médio de resolução, contagem por situação, por tipo de problema e por departamento. Com `area`, são os indicadores DAQUELA área — é o contexto do painel (#13); sem ela, de todas as que a pessoa atende.',
  })
  @ApiOkResponse({ description: 'Contagens e o tempo médio de resolução em horas.' })
  async dashboard(
    @CurrentUser() user: RequestUser,
    @Query() query: TicketDashboardQueryDto,
  ): Promise<TicketDashboard> {
    return this.service.dashboard(user, query.area);
  }

  /* Vem ANTES de `:id`, pelo mesmo motivo de `dashboard`. */
  @Get('export')
  @ApiOperation({
    summary: 'Baixa o relatório dos chamados',
    description:
      'Os MESMOS filtros da fila, sem página — o arquivo leva tudo que casou, no formato escolhido (Excel, Word ou PDF).',
  })
  @ApiProduces(
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/pdf',
  )
  @ApiOkResponse({ description: 'O arquivo do relatório, pronto para baixar.' })
  async exportReport(
    @CurrentUser() user: RequestUser,
    @Query() query: TicketReportQueryDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const report = await this.service.exportList(user, query);

    res.set({
      'Content-Type': report.contentType,
      'Content-Disposition': `attachment; filename="${report.fileName}"`,
    });

    return new StreamableFile(report.buffer);
  }

  @Get()
  @ApiOperation({
    summary: 'Lista chamados',
    description:
      'Do mais novo para o mais antigo. A busca procura no nome de quem abriu, na descrição, no responsável e na solução.',
  })
  @ApiOkResponse({ type: TicketListResponseDto })
  async list(
    @CurrentUser() user: RequestUser,
    @Query() query: TicketListQueryDto,
  ): Promise<TicketListResponseDto> {
    return this.service.list(user, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Abre um chamado no painel' })
  @ApiOkResponse({ type: TicketDto })
  @ApiNotFoundResponse({ description: 'Chamado não encontrado.' })
  async findById(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<TicketDto> {
    return this.service.findById(user, id);
  }

  @Get(':id/people')
  @ApiOperation({
    summary: 'As pessoas de um chamado, no painel',
    description:
      'Os vinculados (a lista que se edita) e quem pode ser avisado de um andamento: quem abriu, os vinculados e o responsável, menos quem pediu.',
  })
  @ApiOkResponse({ type: TicketPeopleDto })
  @ApiNotFoundResponse({ description: 'Chamado não encontrado.' })
  async listPeople(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<TicketPeopleDto> {
    return this.service.listPeople(user, id);
  }

  @Put(':id/watchers')
  @ApiOperation({
    summary: 'Troca as pessoas vinculadas a um chamado',
    description:
      'Manda a lista inteira, como ela deve ficar. Pode quem abriu, quem já está vinculado e quem atende alguma área do chamado. Quem entrou e quem saiu fica na linha do tempo.',
  })
  @ApiBody({ type: UpdateTicketWatchersDto })
  @ApiOkResponse({ type: [TicketPersonDto] })
  @ApiNotFoundResponse({ description: 'Chamado não encontrado.' })
  @ApiUnprocessableEntityResponse({ description: 'Alguma pessoa não está ativa no admin-console.' })
  async updateWatchers(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateTicketWatchersDto,
  ): Promise<TicketPersonDto[]> {
    return this.service.updateWatchers(user, id, body);
  }

  @Get(':id/relations')
  @ApiOperation({
    summary: 'Lista os chamados vinculados a este chamado',
    description: 'Traz todos os chamados relacionados ao chamado informado.',
  })
  @ApiOkResponse({ type: [TicketRelationDto] })
  @ApiNotFoundResponse({ description: 'Chamado não encontrado.' })
  async listRelations(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<TicketRelationDto[]> {
    return this.relationsService.list(user, id);
  }

  @Post(':id/relations')
  @ApiOperation({
    summary: 'Vincula outro chamado a este',
    description: 'Relaciona um chamado existente ao chamado atual.',
  })
  @ApiBody({ type: AddTicketRelationDto })
  @ApiOkResponse({ type: [TicketRelationDto] })
  @ApiNotFoundResponse({ description: 'Chamado não encontrado.' })
  @ApiBadRequestResponse({ description: 'Não é possível vincular um chamado a ele mesmo.' })
  async addRelation(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: AddTicketRelationDto,
  ): Promise<TicketRelationDto[]> {
    return this.relationsService.add(user, id, body.relatedTicketId);
  }

  @Delete(':id/relations/:relatedTicketId')
  @ApiOperation({
    summary: 'Remove o vínculo com outro chamado',
    description: 'Desfaz a relação entre os dois chamados.',
  })
  @ApiOkResponse({ type: [TicketRelationDto] })
  @ApiNotFoundResponse({ description: 'Chamado não encontrado.' })
  async removeRelation(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('relatedTicketId', ParseIntPipe) relatedTicketId: number,
  ): Promise<TicketRelationDto[]> {
    return this.relationsService.remove(user, id, relatedTicketId);
  }

  @Put(':id/computers')
  @ApiOperation({
    summary: 'Troca as máquinas vinculadas a um chamado',
    description:
      'Manda a lista inteira, como ela deve ficar (lista vazia desvincula todas). A primeira vira a `computerId` do chamado. Quem saiu e quem entrou fica na linha do tempo.',
  })
  @ApiBody({ type: UpdateTicketComputersDto })
  @ApiOkResponse({ type: TicketDto })
  @ApiNotFoundResponse({ description: 'Chamado não encontrado.' })
  @ApiUnprocessableEntityResponse({ description: 'Alguma máquina não existe no inventário.' })
  async updateComputers(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateTicketComputersDto,
  ): Promise<TicketDto> {
    return this.service.updateComputers(user, id, body);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Corrige os dados de um chamado',
    description:
      'Muda a urgência, a área, o tipo de problema, a máquina e o responsável — e registra a alteração na linha do tempo. O ESTÁGIO não muda por aqui: ele só muda lançando um histórico (`POST /tickets/:id/histories`). Nada que identifique quem abriu pode ser alterado.',
  })
  @ApiOkResponse({ type: TicketDto })
  @ApiNotFoundResponse({ description: 'Chamado não encontrado.' })
  @ApiForbiddenResponse({ description: 'O perfil de quem pediu não permite atender chamados.' })
  async update(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateTicketDto,
  ): Promise<TicketDto> {
    return this.service.update(user, id, body);
  }

  @Post(':id/whatsapp-notice')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Avisa pelo WhatsApp que o chamado ficou pronto',
    description:
      'A mensagem sai pelo número vinculado do RESPONSÁVEL pelo chamado. Devolve o desfecho: `queued` quando entrou na fila de saída (sai em seguida, com novas tentativas se o WhatsApp estiver fora); qualquer outro valor diz por que nem entrou (sem responsável, sem número vinculado, pessoa não pediu aviso), e a tela oferece o link manual.',
  })
  @ApiOkResponse({ type: TicketNoticeDto })
  async notifyReady(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<TicketNoticeDto> {
    return this.service.notifyReady(user, id);
  }

  @Get(':id/whatsapp-notices')
  @ApiOperation({
    summary: 'Lista os avisos de WhatsApp de um chamado',
    description:
      'Os avisos que o chamado gerou ("chamado recebido", "chamado pronto"), do mais novo para o mais antigo: se saíram, se estão na fila ou se pararam — e por quê. Não traz o texto nem o telefone.',
  })
  @ApiOkResponse({ type: [WhatsappNoticeDto] })
  @ApiNotFoundResponse({ description: 'Chamado não encontrado.' })
  async notices(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<WhatsappNoticeDto[]> {
    return this.service.whatsappNotices(user, id);
  }

  @Post(':id/whatsapp-notices/:noticeId/retry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reenvia um aviso de WhatsApp que não saiu',
    description:
      'Põe de volta na fila um aviso que parou (`failed` ou `discarded`), com mais 1 dia de tentativas. O que está na fila ou já saiu não é reenviado.',
  })
  @ApiOkResponse({ type: WhatsappNoticeDto })
  @ApiNotFoundResponse({ description: 'Chamado ou aviso não encontrado.' })
  @ApiConflictResponse({ description: 'O aviso está na fila ou já saiu.' })
  async retryNotice(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('noticeId', ParseIntPipe) noticeId: number,
  ): Promise<WhatsappNoticeDto> {
    return this.service.retryWhatsappNotice(user, id, noticeId);
  }

  @Post(':id/areas')
  @ApiOperation({
    summary: 'Soma uma área participante ao chamado (#13)',
    description:
      'Ex.: um chamado de Infra que também precisa de Manutenção. A área original não muda. Só quem gerencia alguma área do chamado pode somar outra.',
  })
  @ApiOkResponse({ type: TicketDto })
  @ApiNotFoundResponse({ description: 'Chamado não encontrado.' })
  @ApiForbiddenResponse({ description: 'Só gestor de alguma área do chamado pode somar outra.' })
  async addArea(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: AddTicketAreaDto,
  ): Promise<TicketDto> {
    return this.service.addArea(user, id, body.area);
  }

  @Delete(':id/areas/:area')
  @ApiOperation({
    summary: 'Tira uma área participante do chamado (#13)',
    description: 'A área original nunca pode ser removida por aqui — só reclassificada (PATCH).',
  })
  /* `TicketArea` é um tipo, não uma classe: o build (SWC) não deixa o tipo do parâmetro para o
     Swagger, que sem isto tiraria `area` do contrato. */
  @ApiParam({ name: 'area', type: String })
  @ApiOkResponse({ type: TicketDto })
  @ApiNotFoundResponse({ description: 'Chamado não encontrado.' })
  @ApiForbiddenResponse({ description: 'Só gestor de alguma área do chamado pode remover outra.' })
  async removeArea(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('area') area: TicketArea,
  ): Promise<TicketDto> {
    return this.service.removeArea(user, id, area);
  }
}
