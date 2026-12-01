import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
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
  DisposalEntryDto,
  DisposalListQueryDto,
} from '../dto/disposals.dto';
import { DisposalsService } from '../service/disposals.service';

/** O controller só recebe e entrega. Toda regra mora no service. */
@ApiTags('Descarte')
@ModuleContext('infra')
@Controller('disposals')
export class DisposalsController {
  constructor(private readonly service: DisposalsService) {}

  @Get()
  @ApiOperation({
    summary: 'Lista unificada do Descarte de Infraestrutura',
    description:
      'Retorna computadores do inventário, peças baixadas do depósito (direto ou por chamado) e itens livres descartados, do mais recente para o mais antigo.',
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
    summary: 'Cadastra um item no Descarte (computador, peça do depósito ou item livre)',
    description:
      'Descarta um computador do inventário, dá baixa de descarte em uma peça do depósito ou registra um item avulso, com vínculo opcional a chamado, máquina ou depósito.',
  })
  @ApiCreatedResponse({ type: DisposalEntryDto })
  async create(
    @CurrentUser() user: RequestUser,
    @Body() body: CreateDisposalDto,
  ): Promise<DisposalEntryDto> {
    return this.service.create(user, body);
  }

  @Delete(':origin/:id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Estorna ou devolve um item do Descarte',
    description:
      'Devolve um computador ao inventário, estorna o descarte de uma peça ao depósito (quando não veio do encerramento de chamado) ou remove um item livre.',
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
