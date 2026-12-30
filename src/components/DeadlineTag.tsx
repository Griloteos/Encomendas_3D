import { getDeadlineInfo } from '../utils/deadline'

interface DeadlineTagProps {
  deliveryDate: string
}

const colorStyles = {
  red: 'bg-red-500/15 text-red-400 border-red-500/30',
  orange: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
  yellow: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
  blue: 'bg-blue-500/15 text-blue-400 border-blue-500/30'
}

export default function DeadlineTag({ deliveryDate }: DeadlineTagProps) {
  const info = getDeadlineInfo(deliveryDate)

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${colorStyles[info.color]}`}>
      {info.label}
    </span>
  )
}