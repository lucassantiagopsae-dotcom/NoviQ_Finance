"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Plus } from "lucide-react"
import { toast } from "sonner"

import { criarCartao, editarCartao, type CartaoInput } from "@/app/actions/cartoes"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"

/** Valores de um cartão existente, para o modo edição. */
export interface CartaoExistente {
  id: string
  nome: string
  diaFechamento: number
  diaVencimento: number
}

interface CartaoModalProps {
  subcontaId: string
  /** Quando presente, o modal abre em modo edição daquele cartão. */
  cartao?: CartaoExistente
  /** Gatilho customizado. Se ausente, usa o botão "Novo cartão" padrão. */
  trigger?: React.ReactNode
  /** Abertura controlada (opcional). Se ausente, o modal controla seu estado. */
  open?: boolean
  /** Callback de mudança de abertura no modo controlado. */
  onOpenChange?: (aberto: boolean) => void
}

const diaSchema = z
  .number({ error: "Informe o dia." })
  .int("Use um dia inteiro.")
  .min(1, "O dia deve ser entre 1 e 31.")
  .max(31, "O dia deve ser entre 1 e 31.")

const formSchema = z.object({
  nome: z.string().trim().min(1, "Informe o nome do cartão."),
  diaFechamento: diaSchema,
  diaVencimento: diaSchema,
})

type FormValues = z.infer<typeof formSchema>

/**
 * **Modal de cartão de crédito** (Spec 38 · RF‑18) — nome, dia de fechamento e
 * dia de vencimento. Só isso: limite, bandeira e dígitos ficaram de fora porque
 * não foram pedidos (R18.1).
 *
 * Os dois dias não são cosméticos — são a entrada da regra que decide em que mês
 * cada compra vai aparecer no Controle Mensal (`lib/cartao.ts`). Por isso o
 * modal explica a regra em vez de só pedir dois números.
 *
 * Segue o padrão do `CategoriaModal` (R18.2): Server Action + `router.refresh()`
 * + toast.
 */
export function CartaoModal({
  subcontaId,
  cartao,
  trigger,
  open: openControlado,
  onOpenChange,
}: CartaoModalProps) {
  const router = useRouter()
  const editando = cartao !== undefined
  const [openInterno, setOpenInterno] = React.useState(false)
  const [enviando, setEnviando] = React.useState(false)

  const controlado = openControlado !== undefined
  const open = controlado ? openControlado : openInterno
  const setOpen = React.useCallback(
    (aberto: boolean) => {
      if (!controlado) setOpenInterno(aberto)
      onOpenChange?.(aberto)
    },
    [controlado, onOpenChange]
  )

  const valoresIniciais = React.useCallback(
    (): FormValues => ({
      nome: cartao?.nome ?? "",
      diaFechamento: cartao?.diaFechamento ?? 1,
      diaVencimento: cartao?.diaVencimento ?? 10,
    }),
    [cartao]
  )

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: valoresIniciais(),
  })

  async function onSubmit(values: FormValues) {
    setEnviando(true)
    try {
      const payload: CartaoInput = {
        nome: values.nome.trim(),
        diaFechamento: values.diaFechamento,
        diaVencimento: values.diaVencimento,
      }
      if (editando) {
        await editarCartao(subcontaId, cartao.id, payload)
        toast.success("Cartão atualizado.")
      } else {
        await criarCartao(subcontaId, payload)
        toast.success("Cartão criado.")
      }
      setOpen(false)
      router.refresh()
    } catch (erro) {
      toast.error(
        erro instanceof Error ? erro.message : "Não foi possível salvar o cartão."
      )
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(aberto) => {
        setOpen(aberto)
        if (!aberto) form.reset(valoresIniciais())
      }}
    >
      {!controlado && (
        <DialogTrigger asChild>
          {trigger ?? (
            <Button variant="outline">
              <Plus />
              Novo cartão
            </Button>
          )}
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editando ? "Editar cartão" : "Novo cartão"}</DialogTitle>
          <DialogDescription>
            O fechamento e o vencimento definem em que mês cada compra aparece no
            Controle Mensal.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="nome"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nome</FormLabel>
                  <FormControl>
                    <Input placeholder="Ex.: Nubank, Itaú…" autoFocus {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="diaFechamento"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Dia do fechamento</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={31}
                        {...field}
                        // O input devolve string; o schema espera number.
                        onChange={(e) => field.onChange(e.target.valueAsNumber)}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="diaVencimento"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Dia do vencimento</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={31}
                        {...field}
                        onChange={(e) => field.onChange(e.target.valueAsNumber)}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormDescription>
              Compra feita <strong>antes</strong> do fechamento entra na fatura que
              fecha no mês; a partir do dia do fechamento, vai para a próxima. A
              despesa aparece no mês do vencimento.
              {editando ? (
                <>
                  {" "}
                  Mudar esses dias vale para os <strong>próximos</strong>{" "}
                  lançamentos — os que já existem não são remanejados.
                </>
              ) : null}
            </FormDescription>

            <DialogFooter>
              <Button type="submit" disabled={enviando}>
                {enviando
                  ? "Salvando…"
                  : editando
                    ? "Salvar alterações"
                    : "Criar cartão"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
