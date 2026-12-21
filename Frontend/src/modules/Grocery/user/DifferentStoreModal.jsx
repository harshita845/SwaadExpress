import { useState } from "react"
import { AlertTriangle, Store } from "lucide-react"
import { cn } from "@food/utils/utils"
import { Button, GOLD_TEXT, Sheet, SOFT_TEXT } from "./ui"

function DifferentStoreContent({ conflict, busy, onContinue, onConfirm }) {
  const [confirming, setConfirming] = useState(false)
  const storeName = conflict.currentStoreName || "another store"

  if (!confirming) {
    return (
      <Sheet
        title="Different Store"
        onClose={onContinue}
        footer={
          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <Button tone="line" className="sm:flex-1" onClick={onContinue}>
              Continue Shopping
            </Button>
            <Button className="sm:flex-1" onClick={() => setConfirming(true)}>
              Change Store
            </Button>
          </div>
        }
      >
        <div className="flex flex-col items-center text-center sm:items-start sm:text-left">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#F6EDCF] dark:bg-[#8C6914]/20">
            <Store className={cn("h-7 w-7", GOLD_TEXT)} />
          </span>
          <p className="text-base leading-relaxed text-gray-800 dark:text-gray-200">
            Your cart already contains items from{" "}
            <strong className="font-extrabold text-gray-900 dark:text-white">{storeName}</strong>.
          </p>
          <p className={cn("mt-2 text-sm leading-relaxed", SOFT_TEXT)}>
            You can only order products from one store at a time. Choose products from {storeName} or change your store.
          </p>
        </div>
      </Sheet>
    )
  }

  return (
    <Sheet
      title="Change Store?"
      onClose={busy ? () => {} : onContinue}
      footer={
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button tone="line" className="sm:flex-1" disabled={busy} onClick={onContinue}>
            Cancel
          </Button>
          <Button tone="danger" className="sm:flex-1" busy={busy} onClick={onConfirm}>
            Change Store
          </Button>
        </div>
      }
    >
      <div className="flex flex-col items-center text-center sm:items-start sm:text-left">
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
          <AlertTriangle className="h-7 w-7" />
        </span>
        <p className="text-base leading-relaxed text-gray-800 dark:text-gray-200">
          Your cart contains items from{" "}
          <strong className="font-extrabold text-gray-900 dark:text-white">{storeName}</strong>.
        </p>
        <p className={cn("mt-2 text-sm leading-relaxed", SOFT_TEXT)}>
          Changing the store will remove the current grocery cart items.
        </p>
      </div>
    </Sheet>
  )
}

/**
 * Two-step modal shown when a customer tries to add a grocery item from a different store
 * while their grocery cart already contains items from another store.
 */
export default function DifferentStoreModal({ conflict, busy, onContinue, onConfirm }) {
  if (!conflict) return null
  return (
    <DifferentStoreContent
      key={`${conflict.currentStoreId}-${conflict.productStoreId}-${conflict.pendingAction?.row?.variantId || "action"}`}
      conflict={conflict}
      busy={busy}
      onContinue={onContinue}
      onConfirm={onConfirm}
    />
  )
}
