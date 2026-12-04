# Design system: CILAS

This file points to the system. It holds no token values, so that no value has two homes. For the same reason it has no DESIGN.md token frontmatter. Preferences about how to use the system are in [taste.md](taste.md).

## Overview

The UI is built from Arc components on Arc foundation tokens. Arc's own visual rules are in [the Arc design guide](../arc/design.md).

## Colors

Semantic roles from [foundation.css](../../../src/components/arc/foundation.css). Portal pages add their own tokens in [tokens.css](../../../src/portal/theme/tokens.css).

## Typography

The type scale, font families, line heights and tracking tokens are in [foundation.css](../../../src/components/arc/foundation.css). Arabic overrides belong there too, once, not in components.

## Layout

Spacing and control height tokens are in [foundation.css](../../../src/components/arc/foundation.css). Responsive preferences are in [taste.md](taste.md).

## Elevation and depth

Shadow tokens are in [foundation.css](../../../src/components/arc/foundation.css).

## Shapes

Radius tokens are in [foundation.css](../../../src/components/arc/foundation.css). Portal pages override some of them in [tokens.css](../../../src/portal/theme/tokens.css).

## Components

Installed Arc components are in `src/components/arc/`. Wrappers for parts that free Arc lacks are in `src/components/sdk/` ([README](../../../src/components/sdk/README.md)). The order of choice is in `AGENTS.md`.

## Do's and don'ts

- Use tokens, not raw values.
- Check light and dark themes, English and Arabic.
