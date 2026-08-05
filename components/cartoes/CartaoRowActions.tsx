"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { MoreVertical, Pencil, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { removerCartao } from "@/app/actions/cartoes"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { CartaoModal, type CartaoExistente } from "@/components/cartoes/CartaoModal"

/**
 * Ações de uma linha de cartão: editar e excluir (Spec 38 · RF‑18).
 *
 * ⚠️ **R18.3 — dado financeiro não some silenciosamente.** Excluir o cartão é
 * soft delete e **não** apaga em cascata: as despesas lançadas nele continuam no
 * histórico, no mesmo mês de fatura em que já estavam. Quando existem
 * lançamentos, o diálogo diz quantos são e o que acontece com eles — em vez de
 * apagar e deixar o cliente descobrir depois que o mês mudou de valor.
 */
export function CartaoRowActions({
  subcontaId,
  cartao,
  qtdLancamentos,
}: {
  subcontaId: string
  cartao: CartaoExistente
  /** Quantas despesas já foram lançadas neste cartão. */
  qtdLancamentos: number
}) {
  const router = useRouter()
  const [editarAberto, setEditarAberto] = React.useState(false)
  const [excluirAberto, setExcluirAberto] = React.useState(false)
  const [excluindo, setExcluindo] = React.useState(false)

  async function confirmarExclusao() {
    setExcluindo(true)
    try {
      await removerCartao(subcontaId, cartao.id)
      setExcluirAberto(false)
      toast.success("Cartão excluído.")
      router.refresh()
    } catch (erro) {
      toast.error(
        erro instanceof Error ? erro.message : "Não foi possível excluir o cartão."
      )
    } finally {
      setExcluindo(false)
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground"
            aria-label={`Ações do cartão ${cartao.nome}`}
          >
            <MoreVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setEditarAberto(true)}>
            <Pencil />
            Editar
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={(e) => {
              e.preventDefault()
              setExcluirAberto(true)
            }}
          >
            <Trash2 />
            Excluir
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <CartaoModal
        subcontaId={subcontaId}
        cartao={cartao}
        open={editarAberto}
        onOpenChange={setEditarAberto}
      />

      <Dialog open={excluirAberto} onOpenChange={setExcluirAberto}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir o cartão {cartao.nome}?</DialogTitle>
            <DialogDescription>
              {qtdLancamentos === 0
                ? "O cartão sai da lista e deixa de aparecer no lançamento de despesas."
                : `Este cartão tem ${qtdLancamentos} ${
                    qtdLancamentos === 1 ? "despesa lançada" : "despesas lançadas"
                  }. Elas continuam no histórico, no mesmo mês de fatura — nada é apagado. O cartão só deixa de aparecer para novos lançamentos.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setExcluirAberto(false)}
              disabled={excluindo}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={confirmarExclusao}
              disabled={excluindo}
            >
              {excluindo ? "Excluindo…" : "Excluir cartão"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
