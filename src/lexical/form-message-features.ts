import {
  BlockquoteFeature,
  HeadingFeature,
  HorizontalRuleFeature,
  InlineToolbarFeature,
  UnderlineFeature,
} from '@payloadcms/richtext-lexical'

import { questionDescriptionFeatures } from '@/lexical/question-description-features'

/** A form message: the question help text's tools, plus section headings, quotes and dividers. */
export const formMessageFeatures = () => [
  ...questionDescriptionFeatures(),
  UnderlineFeature(),
  HeadingFeature({ enabledHeadingSizes: ['h2', 'h3', 'h4'] }),
  BlockquoteFeature(),
  HorizontalRuleFeature(),
  InlineToolbarFeature(),
]
