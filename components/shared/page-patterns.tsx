import type { ReactNode } from 'react'
import { classNames } from '@/utils/class-names'
import { Skeleton } from './display'
import { LoadingAnnouncement } from './loading-announcement'

type HeadingLevel = 'h1' | 'h2' | 'h3'

interface PageContainerProps {
  children: ReactNode
  className?: string
}

interface SectionHeaderProps {
  title: string
  actions?: ReactNode
  className?: string
  level?: HeadingLevel
}

interface CardWrapperProps {
  children: ReactNode
  className?: string
  contentSpacing?: 'default' | 'compact' | 'none'
  title?: string
  titleSize?: 'default' | 'small'
}

interface TableWrapperProps {
  children: ReactNode
  className?: string
  label?: string
}

interface StateProps {
  title: string
  action?: ReactNode
  className?: string
  description?: string
}

interface LoadingStateProps extends StateProps {
  skeletonOnly?: boolean
}

export function PageContainer({ children, className }: PageContainerProps) {
  return <div className={classNames('page-container', className)}>{children}</div>
}

export function SectionHeader({
  actions,
  className,
  level = 'h1',
  title,
}: SectionHeaderProps) {
  const Heading = level

  return (
    <div className={classNames('section-header', className)}>
      <div className="section-header__copy">
        <Heading className="section-title section-header__title">{title}</Heading>
      </div>
      {actions ? <div className="section-header__actions">{actions}</div> : null}
    </div>
  )
}

export function CardWrapper({
  children,
  className,
  contentSpacing = 'default',
  title,
  titleSize = 'default',
}: CardWrapperProps) {
  return (
    <section className={classNames(
      'card panel card-wrapper',
      contentSpacing === 'compact' ? 'card-wrapper--compact' : '',
      contentSpacing === 'none' ? 'card-wrapper--flush' : '',
      className,
    )}>
      {title ? <h2 className={classNames('section-title', titleSize === 'small' ? 'card-wrapper__title--small' : '')}>{title}</h2> : null}
      {children}
    </section>
  )
}

export function TableWrapper({ children, className, label }: TableWrapperProps) {
  const regionProps = label ? { 'aria-label': label, role: 'region' as const, tabIndex: 0 } : {}

  return (
    <div className={classNames('card panel table-wrapper', className)} {...regionProps}>
      <div className="table-wrap">{children}</div>
    </div>
  )
}

export function EmptyState({ action, className, description, title }: StateProps) {
  return (
    <div className={classNames('state-card state-card--empty', className)}>
      <div>
        <strong>{title}</strong>
        {description ? <p>{description}</p> : null}
      </div>
      {action ? <div className="state-card__action">{action}</div> : null}
    </div>
  )
}

export function LoadingState({ className, description, skeletonOnly = false, title }: LoadingStateProps) {
  const loadingLabel = description ? `${title}. ${description}` : title

  return (
    <div className={classNames('state-card state-card--loading', className)} role={skeletonOnly ? undefined : 'status'} aria-live={skeletonOnly ? undefined : 'polite'}>
      {skeletonOnly ? (
        <>
          <LoadingAnnouncement message={loadingLabel} />
          <Skeleton className="state-card__skeleton" lines={3} />
        </>
      ) : (
        <div>
          <strong>{title}</strong>
          {description ? <p>{description}</p> : null}
        </div>
      )}
    </div>
  )
}

export function ErrorState({ action, className, description, title }: StateProps) {
  return (
    <div className={classNames('state-card state-card--error', className)} role="alert">
      <div>
        <strong>{title}</strong>
        {description ? <p>{description}</p> : null}
      </div>
      {action ? <div className="state-card__action">{action}</div> : null}
    </div>
  )
}
