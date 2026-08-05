"use client"

import * as React from "react"
import { ChevronDown, CreditCard } from "lucide-react"

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { useIsMobile } from "@/hooks/use-mobile"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatarMoeda, type GrupoCategoria } from "@/lib/calculations"
import { cn } from "@/lib/utils"

import {
  LancamentoModal,
  type CartaoOption,
  type CategoriaOption,
  type LancamentoEmEdicao,
  type ObjetivoOption,
} from "@/components/lancamento/LancamentoModal"
import type { LancamentoDetalhe, ResumoCartao } from "@/lib/extrato"
import { ListaLancamentos } from "./ListaLancamentos"
import { corTom, descreverDiferenca, semaforoLinha } from "./financeiro-ui"

/** Uma linha (categoria) dentro de um bloco. */
export interface LinhaBloco {
  /** Id da categoria. */
  id: string
  /** Nome exibido. */
  nome: string
  /** Planejado da categoria no mês. */
  planejado: number
  /** Realizado da categoria no mês. */
  realizado: number
  /** Diferença já assinada pela favorabilidade (positivo = bom). */
  diferenca: number
  /** Lançamentos que compõem o realizado — base do drill-down (Spec 37). */
  lancamentos: LancamentoDetalhe[]
}

export interface BlocoGrupoProps {
  /** Título do bloco (ex.: "Renda", "Despesa Fixa"). */
  titulo: string
  /**
   * Grupo do bloco. Usado **só para escolher a palavra** da coluna Diferença
   * ("faltam" numa renda, "sobra" numa despesa) — a cor continua saindo da
   * comparação, não do grupo (Spec 28 · R2).
   */
  grupo: GrupoCategoria
  /**
   * Ícone do bloco, **já renderizado**.
   *
   * ⚠️ Precisa ser um elemento (`<Wallet />`), não o componente (`Wallet`).
   * Desde a Spec 35 este é um Client Component, e o React não consegue
   * serializar uma função de componente atravessando a fronteira
   * servidor→cliente — passar o componente cru quebra a página inteira.
   */
  icone: React.ReactNode
  /** Linhas de categoria já calculadas. */
  linhas: ReadonlyArray<LinhaBloco>
  /** Totais do bloco. */
  total: { planejado: number; realizado: number; diferenca: number }
  /**
   * Despesas do bloco agrupadas por cartão (Spec 38 · RF‑21) — visão cruzada,
   * **já contida** nas linhas acima. Não somar ao total.
   */
  cartoesDoBloco?: ReadonlyArray<ResumoCartao>
  /** Contexto para editar um lançamento sem sair da tela (Spec 37). */
  subcontaId: string
  categorias: CategoriaOption[]
  objetivos: ObjetivoOption[]
  /** Cartões da conta — o modal de edição precisa da lista. */
  cartoes?: CartaoOption[]
}

/** Célula numérica padrão (mono, tabular, alinhada à direita). */
function CelulaValor({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <TableCell
      className={cn("text-right font-mono tabular-nums", className)}
    >
      {children}
    </TableCell>
  )
}

/**
 * Bloco de um grupo (Renda / Despesa Fixa / Despesa Variável) com a tabela
 * Planejado × Realizado × Diferença por categoria + total. Presentational —
 * todo cálculo chega pronto via props. Tokens do design system → dark + light.
 *
 * A Diferença chega **já assinada pela favorabilidade** (Spec 28): o bloco não
 * conhece o grupo, só pinta `+` de verde e `−` de vermelho.
 *
 * **Colapsável (Spec 35 · RF‑16):** com 4 blocos a tela do celular fica longa
 * demais toda aberta, então o padrão é **expandido no desktop e recolhido no
 * mobile** (PRD Q4). O **total continua visível no cabeçalho mesmo fechado** —
 * é exatamente isso que faz o recolhimento valer a pena: o cliente entra, lê os
 * totais e sai, sem precisar abrir tabela nenhuma.
 */
export function BlocoGrupo({
  titulo,
  grupo,
  icone,
  linhas,
  total,
  cartoesDoBloco = [],
  subcontaId,
  categorias,
  objetivos,
  cartoes = [],
}: BlocoGrupoProps) {
  // Drill-down: qual linha esta expandida e qual lancamento esta em edicao.
  const [linhaAberta, setLinhaAberta] = React.useState<string | null>(null)
  const [cartaoAberto, setCartaoAberto] = React.useState<string | null>(null)
  const [emEdicao, setEmEdicao] = React.useState<LancamentoEmEdicao | null>(null)

  /** Abre o modal de edição a partir de qualquer drill-down (categoria ou cartão). */
  const abrirEdicao = React.useCallback((l: LancamentoDetalhe) => {
    setEmEdicao({
      id: l.id,
      valor: l.valor,
      data: l.data,
      descricao: l.descricao,
      categoriaId: l.categoriaId,
      objetivoId: l.objetivoId,
      grupo: l.grupo,
      cartaoId: l.cartaoId,
    })
  }, [])
  const resumoTotal = descreverDiferenca(grupo, total.planejado, total.realizado)
  const isMobile = useIsMobile()
  // Estado **derivado**, sem efeito: enquanto o usuário não mexer, o padrão
  // acompanha o dispositivo (expandido no desktop, recolhido no mobile — PRD
  // Q4); no primeiro clique a escolha dele passa a mandar. Fazer isso com
  // `useEffect` + `setState` geraria render em cascata.
  const [escolhaDoUsuario, setEscolhaDoUsuario] = React.useState<boolean | null>(
    null
  )
  const aberto = escolhaDoUsuario ?? !isMobile
  const setAberto = setEscolhaDoUsuario

  return (
    <>
    <Collapsible asChild open={aberto} onOpenChange={setAberto}>
      <Card size="sm" className="gap-3">
        <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
          <CollapsibleTrigger
            className={cn(
              "-m-1 flex flex-1 items-center gap-2 rounded-md p-1 text-left",
              "outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              // Alvo de toque ≥44px no mobile (R6).
              "min-h-11 md:min-h-0"
            )}
          >
            <ChevronDown
              className={cn(
                "size-4 shrink-0 text-muted-foreground transition-transform",
                aberto ? "" : "-rotate-90"
              )}
              aria-hidden
            />
            <CardTitle className="flex items-center gap-2 text-base">
              {icone}
              {titulo}
            </CardTitle>
          </CollapsibleTrigger>
          {/* Fora do trigger: continua legível com o bloco recolhido (R4). */}
          <span className={cn("text-sm font-semibold", corTom(resumoTotal.tom))}>
            {resumoTotal.texto}
          </span>
        </CardHeader>
        <CollapsibleContent asChild>
        <CardContent>
        {linhas.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Sem planejado nem lançamentos neste mês.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Categoria</TableHead>
                <TableHead className="text-right">Planejado</TableHead>
                <TableHead className="text-right">Realizado</TableHead>
                <TableHead className="text-right">Diferença</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {linhas.map((linha) => {
                const aberta = linhaAberta === linha.id
                const temLancamentos = linha.lancamentos.length > 0
                return (
                  <React.Fragment key={linha.id}>
                    <TableRow
                      // Clicar na categoria expande os lancamentos do mes (RF-9).
                      // Linha sem lancamento nao expande — nao ha o que mostrar.
                      className={temLancamentos ? "cursor-pointer" : undefined}
                      onClick={
                        temLancamentos
                          ? () => setLinhaAberta(aberta ? null : linha.id)
                          : undefined
                      }
                      aria-expanded={temLancamentos ? aberta : undefined}
                    >
                      <TableCell className="font-medium">
                        <span className="flex items-center gap-1.5">
                          {temLancamentos ? (
                            <ChevronDown
                              className={cn(
                                "size-3.5 shrink-0 text-muted-foreground transition-transform",
                                aberta ? "" : "-rotate-90"
                              )}
                              aria-hidden
                            />
                          ) : (
                            <span className="size-3.5 shrink-0" aria-hidden />
                          )}
                          {linha.nome}
                          {temLancamentos ? (
                            <span className="text-xs text-muted-foreground">
                              ({linha.lancamentos.length})
                            </span>
                          ) : null}
                        </span>
                      </TableCell>
                      <CelulaValor className="text-muted-foreground">
                        {formatarMoeda(linha.planejado)}
                      </CelulaValor>
                      <CelulaValor>{formatarMoeda(linha.realizado)}</CelulaValor>
                      <CelulaValor
                        className={cn(
                          "font-medium",
                          corTom(semaforoLinha(grupo, linha.planejado, linha.realizado))
                        )}
                      >
                        {descreverDiferenca(grupo, linha.planejado, linha.realizado).texto}
                      </CelulaValor>
                    </TableRow>
                    {aberta ? (
                      <TableRow className="hover:bg-transparent">
                        <TableCell colSpan={4} className="bg-muted/30 p-0">
                          <ListaLancamentos
                            subcontaId={subcontaId}
                            lancamentos={linha.lancamentos}
                            onEditar={abrirEdicao}
                          />
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </React.Fragment>
                )
              })}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell>Total</TableCell>
                <CelulaValor>{formatarMoeda(total.planejado)}</CelulaValor>
                <CelulaValor>{formatarMoeda(total.realizado)}</CelulaValor>
                <CelulaValor className={corTom(resumoTotal.tom)}>
                  {resumoTotal.texto}
                </CelulaValor>
              </TableRow>
            </TableFooter>
          </Table>
        )}

        {/* Spec 38 · RF‑21 — as mesmas despesas vistas por cartão.
            É uma visão CRUZADA: cada gasto já está na categoria dele acima
            (cartão é meio de pagamento, não grupo). Fica fora da tabela e
            depois do Total justamente para não parecer uma linha somável. */}
        {cartoesDoBloco.length > 0 && (
          <div className="mt-4 space-y-1 border-t border-border pt-3">
            <p className="text-xs text-muted-foreground">
              Por cartão — já incluído nos valores acima
            </p>
            <ul className="divide-y divide-border">
              {cartoesDoBloco.map((cartao) => {
                const expandido = cartaoAberto === cartao.id
                return (
                  <li key={cartao.id}>
                    <button
                      type="button"
                      className={cn(
                        "flex w-full items-center gap-1.5 py-2 text-left text-sm",
                        "outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                        // Alvo de toque ≥44px no mobile, como o resto da tela.
                        "min-h-11 md:min-h-0"
                      )}
                      aria-expanded={expandido}
                      onClick={() =>
                        setCartaoAberto(expandido ? null : cartao.id)
                      }
                    >
                      <ChevronDown
                        className={cn(
                          "size-3.5 shrink-0 text-muted-foreground transition-transform",
                          expandido ? "" : "-rotate-90"
                        )}
                        aria-hidden
                      />
                      <CreditCard
                        className="size-3.5 shrink-0 text-muted-foreground"
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {cartao.nome}
                        <span className="ml-1 text-xs text-muted-foreground">
                          ({cartao.lancamentos.length})
                        </span>
                      </span>
                      <span className="shrink-0 font-mono tabular-nums">
                        {formatarMoeda(cartao.total)}
                      </span>
                    </button>
                    {expandido && (
                      <div className="bg-muted/30">
                        <ListaLancamentos
                          subcontaId={subcontaId}
                          lancamentos={cartao.lancamentos}
                          onEditar={abrirEdicao}
                        />
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )}
        </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>

    {/*
     * Reusa o LancamentoModal em modo edicao (R1) — nao existe 2o modal.
     *
     * ⚠️ FICA FORA do <Collapsible asChild>: `asChild` usa o Slot do Radix, que
     * exige UM unico filho (React.Children.only). Com o modal como 2o filho, a
     * tela Mensal inteira quebrava ("React.Children.only expected to receive a
     * single React element child") e caia no error boundary. É irmao do
     * Collapsible, nao filho.
     */}
      <LancamentoModal
        subcontaId={subcontaId}
        categorias={categorias}
        objetivos={objetivos}
        cartoes={cartoes}
        lancamento={emEdicao}
        open={emEdicao !== null}
        onOpenChange={(aberto) => {
          if (!aberto) setEmEdicao(null)
        }}
      />
    </>
  )
}
