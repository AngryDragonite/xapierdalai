import React from 'react';
import { Text as RNText, type TextProps } from 'react-native';
import { censor } from '../copy/censor';
import { useCensorship } from '../state/censorship';

function censorChildren(children: React.ReactNode): React.ReactNode {
  if (typeof children === 'string') return censor(children);
  if (Array.isArray(children)) return children.map(c => (typeof c === 'string' ? censor(c) : c));
  return children;
}

/**
 * Drop-in replacement for react-native's Text: use it for every visible text so "tryb z cenzurą"
 * applies everywhere (AI comments, fallbacks, copy, taunts, reports). Nested Texts censor themselves.
 */
export function Text({ children, ...rest }: TextProps) {
  const on = useCensorship();
  return <RNText {...rest}>{on ? censorChildren(children) : children}</RNText>;
}
