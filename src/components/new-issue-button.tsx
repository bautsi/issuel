import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

export function NewIssueButton({
  disabled,
  onClick,
}: {
  disabled?: boolean
  onClick?: () => void
}) {
  const { t } = useTranslation()
  return (
    <Button className="h-8 text-xs" disabled={disabled} onClick={onClick}>
      <Plus aria-hidden="true" />
      {t('New issue')}
    </Button>
  )
}
