import { useTranslation } from 'react-i18next'

export function Star() {
  return <span aria-hidden="true">★ </span>
}

export function FavouriteMark() {
  const { t } = useTranslation()
  return <><Star /><span className="visually-hidden">{t('bag.yourFavourite')}</span></>
}
