export function normaliseCoffeeText(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/gu, ' ')
}

export function coffeeIdentityKey(roaster: string, name: string) {
  return JSON.stringify([normaliseCoffeeText(roaster), normaliseCoffeeText(name)])
}
