import { Instagram, Mail, Send } from 'lucide-react'
import { BehanceIcon } from '@/components/ui/BrandIcons'

export const contacts = [
  {
    label: 'Email',
    value: 'olga.oriami@gmail.com',
    href: 'mailto:olga.oriami@gmail.com',
    icon: Mail,
    external: false,
  },
  {
    label: 'Telegram',
    value: '@oriamio',
    href: 'https://t.me/oriamio',
    icon: Send,
    external: true,
  },
  {
    label: 'Instagram',
    value: '@oriamio',
    href: 'https://instagram.com/oriamio',
    icon: Instagram,
    external: true,
  },
  {
    label: 'Behance',
    value: 'behance.net/oriamio',
    href: 'https://www.behance.net/oriamio',
    icon: BehanceIcon,
    external: true,
  },
]
