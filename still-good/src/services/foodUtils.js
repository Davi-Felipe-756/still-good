export function estaPertoDeVencer(validade) {
    const partesData = /^(\d{4})-(\d{2})-(\d{2})$/.exec(validade ?? '')
    if (!partesData) return false

    const [, ano, mes, dia] = partesData
    const validadeEmUtc = Date.UTC(Number(ano), Number(mes) - 1, Number(dia))
    const dataValidade = new Date(validadeEmUtc)
    if (
        dataValidade.getUTCFullYear() !== Number(ano) ||
        dataValidade.getUTCMonth() !== Number(mes) - 1 ||
        dataValidade.getUTCDate() !== Number(dia)
    ) return false

    const hoje = new Date()
    const hojeEmUtc = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
    const diasAteVencer = (validadeEmUtc - hojeEmUtc) / 86_400_000
    return diasAteVencer >= 0 && diasAteVencer <= 7
}
