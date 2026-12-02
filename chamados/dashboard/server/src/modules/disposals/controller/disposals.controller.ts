import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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
import { disposalOriginSchema } from '@template/shared/schemas/disposal.schema';

import { CurrentUser } from '../../../lib/auth/current-user.decorator';
import { ModuleContext } from '../../../lib/auth/module-context.decorator';
import { type RequestUser } from '../../../lib/auth/request-user.type';
import {
  CreateDisposalDto,
  CreateDisposalReasonDto,
  DisposalEntryDto,
  DisposalListQueryDto,
  DisposalReasonOptionDto,
  UpdateManualDisposalDto,
} from '../dto/disposals.dto';
import { DisposalsService } from '../service/disposals.service';

/** O controller só recebe e entrega. Toda regra mora no service. */
@ApiTags('Descarte')
@ModuleContext('infra')
@Controller('disposals')
export class DisposalsController {
  constructor(private readonly service: DisposalsService) {}

  @Get('reasons')
  @ApiOperation({
    summary: 'Lista os motivos cadastráveis do Descarte',
    description:
      'Retorna motivos cadastrados no catálogo e motivos já usados em descartes anteriores.',
  })
  @ApiOkResponse({ type: [DisposalReasonOptionDto] })
  async reasons(@CurrentUser() user: RequestUser): Promise<DisposalReasonOptionDto[]> {
    return this.service.reasonOptions(user);
  }

  @Post('reasons')
  @HttpCode(201)
  @ApiOperation({
    summary: 'Cadastra um motivo dinâmico de descarte',
    description: 'Adiciona um novo motivo ao catálogo sem duplicar opções equivalentes.',
  })
  @ApiCreatedResponse({ type: DisposalReasonOptionDto })
  async createReason(
    @CurrentUser() user: RequestUser,
    @Body() body: CreateDisposalReasonDto,
  ): Promise<DisposalReasonOptionDto> {
    return this.service.registerReason(user, body.name);
  }

  @Get()
  @ApiOperation({
    summary: 'Lista unificada do Descarte de Infraestrutura',
    description:
      'Retorna máquinas descartadas, peças baixadas do estoque (direto ou por chamado) e itens livres, do mais recente para o mais antigo.',
  })
  @ApiOkResponse({ type: [DisposalEntryDto] })
  async list(
    @CurrentUser() user: RequestUser,
    @Query() query: DisposalListQueryDto,
  ): Promise<DisposalEntryDto[]> {
    return this.service.list(user, query);
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({
    summary: 'Cadastra um item no Descarte (máquina, peça do estoque ou item livre)',
    description:
      'Descarta uma máquina, dá baixa de descarte em uma peça do estoque ou registra um item avulso, com vínculo opcional a chamado, máquina ou estoque.',
  })
  @ApiCreatedResponse({ type: DisposalEntryDto })
  async create(
    @CurrentUser() user: RequestUser,
    @Body() body: CreateDisposalDto,
  ): Promise<DisposalEntryDto> {
    return this.service.create(user, body);
  }

  @Patch('manual/:id')
  @ApiOperation({
    summary: 'Edita um item livre do Descarte',
    description: 'Atualiza nome, categoria, quantidade, motivo, observação e vínculos de um item livre.',
  })
  @ApiOkResponse({ type: DisposalEntryDto })
  @ApiNotFoundResponse({ description: 'Descarte não encontrado.' })
  async updateManual(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateManualDisposalDto,
  ): Promise<DisposalEntryDto> {
    return this.service.updateManual(user, id, body);
  }

  @Post(':origin/:id/restore')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Desfaz o estorno de um descarte arquivado',
    description:
      'Restaura um item livre ou um descarte de peça do estoque arquivado, recalculando o saldo quando se trata de peça.',
  })
  @ApiOkResponse({ type: DisposalEntryDto })
  @ApiNotFoundResponse({ description: 'Descarte estornado não encontrado.' })
  async unarchive(
    @CurrentUser() user: RequestUser,
    @Param('origin') rawOrigin: string,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<DisposalEntryDto> {
    const parsed = disposalOriginSchema.safeParse(rawOrigin);
    if (!parsed.success) {
      throw new BadRequestException('Origem de descarte inválida.');
    }

    return this.service.unarchive(user, parsed.data, id);
  }

  @Delete(':origin/:id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Estorna ou devolve um item do Descarte',
    description:
      'Devolve uma máquina para Máquinas, estorna o descarte de uma peça ao estoque (quando não veio do encerramento de chamado) ou remove um item livre.',
  })
  @ApiNoContentResponse({ description: 'Descarte estornado.' })
  @ApiNotFoundResponse({ description: 'Descarte não encontrado.' })
  async revert(
    @CurrentUser() user: RequestUser,
    @Param('origin') rawOrigin: string,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<void> {
    const parsed = disposalOriginSchema.safeParse(rawOrigin);
    if (!parsed.success) {
      throw new BadRequestException('Origem de descarte inválida.');
    }

    await this.service.revert(user, parsed.data, id);
  }
}
