export function calculateBill(items, discountInput, gstRate) {
  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.unitPrice) * item.quantity,
    0,
  )

  let discount = 0
  if (discountInput?.type === 'amount') {
    discount = Number(discountInput.value)
  } else if (discountInput?.type === 'percent') {
    discount = subtotal * (Number(discountInput.value) / 100)
  }

  if (discount < 0 || discount > subtotal) {
    throw new Error('DISCOUNT_INVALID')
  }

  const taxable = subtotal - discount
  const tax = taxable * gstRate
  const exactTotal = taxable + tax
  const total = Math.round(exactTotal)
  const roundOff = total - exactTotal

  return {
    subtotal: roundMoney(subtotal),
    discount: roundMoney(discount),
    tax: roundMoney(tax),
    roundOff: roundMoney(roundOff),
    total: roundMoney(total),
  }
}

export function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100
}
