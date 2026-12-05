import type { ComponentProps, CSSProperties, ReactNode } from 'react'
import {
  Body,
  Column,
  Container,
  Font,
  Head,
  Heading,
  Html,
  Img,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from 'react-email'

import type { EmailSettings } from './settings'
import { colors, font, link, PHONE_TITLE, responsiveCss, type } from './theme'

const INTER = 'https://fonts.gstatic.com/s/inter/v20/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVu'
const WEIGHTS = { 400: 'OKfMZg', 500: 'I6fMZg', 600: 'GKYMZg' } as const

/**
 * A one-cell table, like React Email's Section, but the class sits on the cell
 * that holds the padding: a stylesheet rule on the table would add padding
 * around the cell's own and never shrink it.
 */
function Panel({
  cellClass,
  tableClass,
  style,
  padding,
  children,
}: {
  cellClass: string
  tableClass?: string
  style?: CSSProperties
  padding: string
  children: ReactNode
}) {
  return (
    <table
      align="center"
      width="100%"
      border={0}
      cellPadding="0"
      cellSpacing="0"
      role="presentation"
      className={tableClass}
      style={style}
    >
      <tbody>
        <tr>
          {/* A long link or word breaks, so it never widens the email past a phone. */}
          <td
            className={cellClass}
            style={{ padding, overflowWrap: 'anywhere', wordBreak: 'break-word' }}
          >
            {children}
          </td>
        </tr>
      </tbody>
    </table>
  )
}

export function Box({ children, center = false }: { children: ReactNode; center?: boolean }) {
  return (
    <Panel
      cellClass="m-box"
      tableClass="m-box-gap"
      padding="40px 20px"
      style={{
        backgroundColor: colors.bg2,
        borderRadius: '10px',
        marginBottom: '8px',
        // No left alignment: each paragraph (dir="auto") aligns to its own start.
        ...(center ? { textAlign: 'center' as const } : {}),
      }}
    >
      {children}
    </Panel>
  )
}

/**
 * An email's title: smaller on a phone, so a long course name does not wrap a
 * word or two per line; full size on a wider screen (`responsiveCss`).
 */
export function Title({
  size = 28,
  style,
  ...props
}: ComponentProps<typeof Heading> & { size?: 28 | 32 }) {
  return (
    <Heading
      as="h1"
      className={`m-title-${size}`}
      {...props}
      style={{ ...type[size], fontSize: PHONE_TITLE, ...style }}
    />
  )
}

/**
 * The frame of every email, after Barebone: the sail and the institute's
 * name with a word on the right, the content in panels, then the tagline,
 * the social icons, the small print and, for newsletters, the unsubscribe line.
 */
export function EmailLayout({
  settings,
  preview,
  kicker,
  unsubscribe,
  lang = 'en',
  children,
}: {
  settings: EmailSettings
  preview: string
  /** A word or two at the top right, e.g. "Newsletter". */
  kicker?: string
  /** The unsubscribe link's target; leave out for transactional mail. */
  unsubscribe?: string
  /** The email's language; Arabic mail reads right to left. */
  lang?: 'en' | 'ar'
  children: ReactNode
}) {
  return (
    <Html lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <Head>
        {Object.entries(WEIGHTS).map(([weight, file]) => (
          <Font
            key={weight}
            fontFamily="Inter"
            fallbackFontFamily={['Arial', 'sans-serif']}
            webFont={{ url: `${INTER}${file}.ttf`, format: 'truetype' }}
            fontWeight={Number(weight)}
            fontStyle="normal"
          />
        ))}
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>{responsiveCss}</style>
      </Head>
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: colors.bg2, margin: 0, fontFamily: font }}>
        <Container
          className="m-container"
          style={{ maxWidth: '640px', width: '100%', margin: '0 auto' }}
        >
          <Panel cellClass="m-frame" padding="12px 8px" style={{ backgroundColor: colors.bg }}>
            {/* Header */}
            <Panel cellClass="m-head" padding="0 8px" style={{ marginBottom: '12px' }}>
              <Row>
                <Column style={{ verticalAlign: 'middle', padding: '7px 0' }}>
                  <Link href={settings.site} style={{ textDecoration: 'none' }}>
                    <Row>
                      <Column style={{ width: '30px', verticalAlign: 'middle' }}>
                        <Img
                          src={settings.logo.url}
                          alt={settings.logo.alt}
                          height={32}
                          style={{ display: 'block' }}
                        />
                      </Column>
                      <Column style={{ verticalAlign: 'middle', paddingLeft: '8px' }}>
                        <Text
                          style={{ ...type[13], color: colors.fg, margin: 0, lineHeight: '1.25' }}
                        >
                          Cairo Institute of
                          <br />
                          Liberal Arts and Sciences
                        </Text>
                      </Column>
                    </Row>
                  </Link>
                </Column>
                <Column
                  align="right"
                  style={{ verticalAlign: 'middle', padding: '7px 0 7px 12px' }}
                >
                  {kicker ? (
                    <Text style={{ ...type[13], margin: 0, textAlign: 'right' }}>{kicker}</Text>
                  ) : null}
                </Column>
              </Row>
            </Panel>

            {children}

            {/* Footer */}
            <Section style={{ padding: '40px 24px', textAlign: 'center' }}>
              <Text
                style={{
                  ...type[13],
                  margin: '0 auto 32px',
                  maxWidth: '280px',
                  textAlign: 'center',
                }}
              >
                {settings.tagline}
              </Text>
              {settings.social.length ? (
                <Section style={{ marginBottom: '32px', textAlign: 'center' }}>
                  {settings.social.map((s) => (
                    <Link
                      key={s.url}
                      href={s.url}
                      style={{ display: 'inline-block', padding: '0 8px', verticalAlign: 'middle' }}
                    >
                      <Img
                        src={s.icon}
                        alt={s.platform}
                        width={18}
                        height={18}
                        style={{ display: 'block' }}
                      />
                    </Link>
                  ))}
                </Section>
              ) : null}
              <Text style={{ ...type[11], margin: '16px 0 20px', textAlign: 'center' }}>
                {settings.footer.split('\n').map((line, i) => (
                  <span key={i}>
                    {i > 0 ? <br /> : null}
                    {line}
                  </span>
                ))}
                <br />
                {settings.address.url ? (
                  <Link href={settings.address.url} style={{ ...link, color: colors.fg3 }}>
                    {settings.address.text}
                  </Link>
                ) : (
                  settings.address.text
                )}
              </Text>
              {unsubscribe ? (
                <Text style={{ ...type[11], margin: 0, textAlign: 'center' }}>
                  <Link
                    href={unsubscribe}
                    style={{ color: colors.fg3, textDecoration: 'underline' }}
                  >
                    {settings.texts.newsletter.unsubscribe}
                  </Link>{' '}
                  from CILAS emails.
                </Text>
              ) : null}
            </Section>
          </Panel>
        </Container>
      </Body>
    </Html>
  )
}
