import { CreditCard, Tags } from "lucide-react"

import { createSupabaseServerClient } from "@/lib/supabase-server"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { CategoriaModal } from "@/components/categorias/CategoriaModal"
import { CategoriaRowActions } from "@/components/categorias/CategoriaRowActions"
import { CartaoModal } from "@/components/cartoes/CartaoModal"
import { CartaoRowActions } from "@/components/cartoes/CartaoRowActions"
import {
  GRUPO_LABEL,
  GRUPOS_TODOS,
  type GrupoCategoria,
} from "@/components/categorias/grupos"

/**
 * Categorias — gerenciamento das categorias da subconta. O grupo de cada
 * categoria (`Fixa` · `Variável` · `Investimento` para despesa; `Renda` para
 * receita) é o que classifica seus lançamentos, já que a despesa não guarda
 * Fixa/Variável por conta própria.
 *
 * Server Component: busca as categorias (RLS-enforced) e agrupa por grupo. As
 * ações de criar/editar/remover ficam em componentes client.
 */

interface CategoriaRow {
  id: string
  nome: string
  grupo: GrupoCategoria
  ordem: number
}

interface CartaoRow {
  id: string
  nome: string
  dia_fechamento: number
  dia_vencimento: number
}

/** Texto de apoio por grupo, mostrado abaixo do título de cada bloco. */
const GRUPO_AJUDA: Record<GrupoCategoria, string> = {
  fixa: "Despesas que se repetem todo mês (aluguel, internet…).",
  variavel: "Despesas que oscilam (alimentação, lazer, transporte…).",
  investimento: "Aportes e aplicações tratados como saída.",
  renda: "Fontes de receita (salário, freelance…).",
}

export default async function CategoriasPage({
  params,
}: {
  params: Promise<{ subcontaId: string }>
}) {
  const { subcontaId } = await params
  const supabase = await createSupabaseServerClient()

  const [{ data: categoriasData }, { data: cartoesData }, { data: usoCartaoData }] =
    await Promise.all([
      supabase
        .from("categorias")
        .select("id, nome, grupo, ordem")
        .eq("subconta_id", subcontaId)
        // Categorias-espelho de objetivo (Spec 36) nao sao gerenciaveis aqui: quem
        // manda nelas e o objetivo. Sem isso virariam categoria fantasma (R12).
        .is("objetivo_id", null)
        .order("ordem"),
      supabase
        .from("cartoes")
        .select("id, nome, dia_fechamento, dia_vencimento")
        .eq("subconta_id", subcontaId)
        .is("deleted_at", null)
        .order("nome"),
      // Quantas despesas dependem de cada cartão — o diálogo de exclusão precisa
      // dizer isso antes de o educador confirmar (R18.3).
      supabase
        .from("lancamentos")
        .select("cartao_id")
        .eq("subconta_id", subcontaId)
        .is("deleted_at", null)
        .not("cartao_id", "is", null),
    ])

  const categorias = (categoriasData ?? []) as unknown as CategoriaRow[]
  const cartoes = (cartoesData ?? []) as unknown as CartaoRow[]

  const lancamentosPorCartao = new Map<string, number>()
  for (const l of (usoCartaoData ?? []) as unknown as Array<{ cartao_id: string }>) {
    lancamentosPorCartao.set(
      l.cartao_id,
      (lancamentosPorCartao.get(l.cartao_id) ?? 0) + 1
    )
  }

  const porGrupo = new Map<GrupoCategoria, CategoriaRow[]>(
    GRUPOS_TODOS.map((g) => [g, []])
  )
  for (const c of categorias) {
    porGrupo.get(c.grupo)?.push(c)
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-4 md:p-8">
      {/* Cabeçalho + ação */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">Categorias</h1>
          <p className="text-sm text-muted-foreground">
            Organize suas despesas e receitas. O grupo define se a despesa é Fixa,
            Variável ou Investimento.
          </p>
        </div>
        <CategoriaModal subcontaId={subcontaId} />
      </div>

      {/* Um bloco por grupo */}
      <div className="space-y-4">
        {GRUPOS_TODOS.map((grupo) => {
          const itens = porGrupo.get(grupo) ?? []
          return (
            <Card key={grupo}>
              <CardHeader>
                <CardTitle className="text-base">{GRUPO_LABEL[grupo]}</CardTitle>
                <CardDescription>{GRUPO_AJUDA[grupo]}</CardDescription>
              </CardHeader>
              <CardContent>
                {itens.length === 0 ? (
                  <p className="py-2 text-sm text-muted-foreground">
                    Nenhuma categoria neste grupo ainda.
                  </p>
                ) : (
                  <ul className="divide-y divide-border">
                    {itens.map((c) => (
                      <li
                        key={c.id}
                        className="flex items-center justify-between gap-2 py-2"
                      >
                        <span className="text-sm text-foreground">{c.nome}</span>
                        <CategoriaRowActions
                          subcontaId={subcontaId}
                          categoria={{ id: c.id, nome: c.nome, grupo: c.grupo }}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Cartões de crédito (Spec 38 · RF‑18) — moram aqui por pedido explícito
          do cliente. O cartão é meio de pagamento, não um grupo de categoria:
          a despesa continua indo para a categoria escolhida (R19.6). */}
      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
          <div className="space-y-1.5">
            <CardTitle className="flex items-center gap-2 text-base">
              <CreditCard className="size-4 text-muted-foreground" aria-hidden />
              Cartões de crédito
            </CardTitle>
            <CardDescription>
              Cadastre os cartões para lançar despesas neles. O fechamento decide
              em que mês a compra aparece no Controle Mensal.
            </CardDescription>
          </div>
          {cartoes.length > 0 && <CartaoModal subcontaId={subcontaId} />}
        </CardHeader>
        <CardContent>
          {cartoes.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <p className="text-sm text-muted-foreground">
                Nenhum cartão cadastrado. Sem cartão, toda despesa entra pelo mês
                da data — que é o certo para dinheiro, Pix e débito.
              </p>
              <CartaoModal subcontaId={subcontaId} />
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {cartoes.map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-2 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm text-foreground">{c.nome}</p>
                    <p className="text-xs text-muted-foreground">
                      Fecha dia {c.dia_fechamento} · vence dia {c.dia_vencimento}
                    </p>
                  </div>
                  <CartaoRowActions
                    subcontaId={subcontaId}
                    cartao={{
                      id: c.id,
                      nome: c.nome,
                      diaFechamento: c.dia_fechamento,
                      diaVencimento: c.dia_vencimento,
                    }}
                    qtdLancamentos={lancamentosPorCartao.get(c.id) ?? 0}
                  />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Estado totalmente vazio (subconta sem nenhuma categoria) */}
      {categorias.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border py-16 text-center">
          <Tags className="size-8 text-muted-foreground" aria-hidden />
          <div className="space-y-1">
            <p className="font-medium text-foreground">Nenhuma categoria ainda</p>
            <p className="text-sm text-muted-foreground">
              Crie sua primeira categoria para começar a classificar os lançamentos.
            </p>
          </div>
          <CategoriaModal subcontaId={subcontaId} />
        </div>
      )}
    </div>
  )
}
