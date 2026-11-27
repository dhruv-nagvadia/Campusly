# Code Structure Guide

This document defines the file organization, naming conventions, and structural patterns for the Healppy Patient codebase.

---

## Folder Anatomy

### Screen Folder

Every screen lives under `src/screens/<feature>/<ScreenName>/` and must follow this structure:

```
src/screens/feature/FeatureName/
├── FeatureName.tsx        # Main component (JSX only, no inline logic)
├── types.ts               # All interfaces, types, and navigation props
├── styles.ts              # All StyleSheet definitions
├── index.ts               # Barrel export: export { default } from './FeatureName'
├── useFeatureName.ts      # Primary logic hook (state, handlers, API calls)
└── validation.ts          # Zod / custom form validation (only if screen has a form)
```

### Component Folder

Every reusable component lives under `src/components/<ComponentName>/` and must follow this structure:

```
src/components/ComponentName/
├── ComponentName.tsx      # Main component
├── types.ts               # Props interface and any internal types
├── styles.ts              # All StyleSheet definitions
├── index.ts               # Barrel export
└── useComponentName.ts    # Logic hook (only if the component has non-trivial logic)
```

### Redux API Folder

Every RTK Query API slice lives under `src/redux/api/<feature>/`:

```
src/redux/api/feature/
├── featureApi.ts          # RTK Query endpoints (createApi / injectEndpoints)
└── types.ts               # All request body types, response types, entity types
```

---

## File Rules

### `types.ts` — Interfaces and Types

- **All** TypeScript `interface` and `type` declarations must live in `types.ts`.
- **Never** define interfaces inline inside `.tsx` or logic hook files.
- Applies to: props, navigation route params, API request/response shapes, domain models.

```typescript
// types.ts
export interface ProfileScreenProps {
  route: RouteProp<RootStackParamList, 'Profile'>;
  navigation: NavigationProp<RootStackParamList>;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
}
```

```typescript
// ProfileScreen.tsx  ← import from types.ts, do NOT redefine here
import { ProfileScreenProps, UserProfile } from './types';
```

### `styles.ts` — StyleSheet

- **All** `StyleSheet.create()` calls must live in `styles.ts`.
- **Never** define styles inline inside `.tsx` files (inline `style={{ ... }}` for truly one-off values is acceptable, but a `StyleSheet` block is not).
- Import the shared theme from `@/utils/Theme` for colors, spacing, and typography.

```typescript
// styles.ts
import { StyleSheet } from 'react-native';
import { Color, FontSize } from '@/utils/Theme';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Color.white,
  },
  title: {
    fontSize: FontSize.lg,
    color: Color.primary,
  },
});
```

```typescript
// ProfileScreen.tsx
import { styles } from './styles';
```

### `index.ts` — Barrel Export

Every folder must have an `index.ts` that re-exports the main component. Import the component from its folder path, not the file directly.

```typescript
// index.ts
export { default } from './ProfileScreen';
// or named export:
export { ProfileScreen } from './ProfileScreen';
```

```typescript
// Elsewhere in the codebase
import ProfileScreen from '@/screens/account/ProfileScreen';  // ✅
import ProfileScreen from '@/screens/account/ProfileScreen/ProfileScreen';  // ❌
```

### `useFeatureName.ts` — Logic Hook

- Extract all state, side-effects, event handlers, and API calls into a custom hook.
- The `.tsx` file should only contain JSX and import from the hook.
- Name the hook after the feature: `useProfileScreen`, `useProductWidget`.

---

## Naming Conventions

| Artifact | Convention | Example |
|---|---|---|
| Screen/Component folder | PascalCase | `ProfileScreen/`, `ProductWidget/` |
| Feature group folder | lowercase | `auth/`, `home/`, `order/` |
| Component file | PascalCase `.tsx` | `ProfileScreen.tsx` |
| Types file | lowercase | `types.ts` |
| Styles file | lowercase | `styles.ts` |
| Logic hook | camelCase with `use` prefix | `useProfileScreen.ts` |
| Utility file | camelCase | `cartUtils.ts`, `formatDate.ts` |
| Service/Manager | PascalCase | `NotificationService.ts`, `AlarmManager.ts` |
| Constants / Theme | PascalCase | `Theme.ts`, `Constants.ts` |
| Barrel export | lowercase | `index.ts` |
| Validation file | lowercase | `validation.ts` |

---

## Import Order

Maintain this order in every file:

```typescript
// 1. React
import React, { useState, useEffect } from 'react';

// 2. React Native
import { View, Text, StyleSheet } from 'react-native';

// 3. Third-party libraries
import { useNavigation } from '@react-navigation/native';
import { useSelector } from 'react-redux';

// 4. Internal — Redux / API
import { useGetProfileQuery } from '@/redux/api/account/accountApi';

// 5. Internal — Components
import { ProductWidget } from '@/components/ProductWidget';

// 6. Internal — Local (same folder)
import { useProfileScreen } from './useProfileScreen';
import { styles } from './styles';
import { UserProfile } from './types';
```

Always use the `@/` alias (resolves to `src/`). Never use relative `../../../` paths.

---

## Theme System

All colors, font sizes, spacing, and font families live in `src/utils/Theme.ts`. Never hardcode values.

```typescript
// ✅ Correct
backgroundColor: Color.primary

// ❌ Wrong
backgroundColor: '#00A99D'
```

---

## What NOT to Do

| Anti-pattern | Fix |
|---|---|
| Interface defined inside `.tsx` | Move to `types.ts` |
| `StyleSheet.create()` inside `.tsx` | Move to `styles.ts` |
| Hardcoded colors / font sizes | Use `Color.*` / `FontSize.*` from `Theme.ts` |
| Logic (state, handlers) inside JSX component | Extract to `useFeatureName.ts` hook |
| Relative `../../../` import paths | Use `@/` alias |
| Importing from `ComponentName.tsx` directly | Import from the folder via `index.ts` |
| Defining API response types inside `featureApi.ts` | Move to `types.ts` in the same folder |

---

## Quick Checklist for New Code

Before opening a PR, verify:

- [ ] All interfaces and types are in `types.ts`
- [ ] All `StyleSheet.create()` calls are in `styles.ts`
- [ ] No hardcoded color / spacing values in styles
- [ ] The folder has an `index.ts` barrel export
- [ ] Business logic is extracted into a `use*.ts` hook
- [ ] All imports use the `@/` alias
- [ ] File and folder names follow the naming table above

---

**Last Updated**: 2026-04-15
