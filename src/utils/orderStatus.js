export const nextStatus = {
  new: ['accepted', 'rejected', 'cancelled'],
  accepted: ['preparing'],
  preparing: ['ready'],
  ready: ['served'],
  served: [],
  rejected: [],
  cancelled: [],
}

export function canChangeStatus(current, next) {
  return nextStatus[current]?.includes(next) || false
}
