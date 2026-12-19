import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { ProductForm } from './ProductForm'

/** Botón "Nuevo producto" (para el catálogo). */
export function NewProductButton() {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus /> Nuevo producto
      </Button>
      <ProductForm open={open} onOpenChange={setOpen} product={null} onSaved={(sku) => sku && navigate(`/productos/${encodeURIComponent(sku)}`)} />
    </>
  )
}
