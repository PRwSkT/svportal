import { FormField, SectionJumpTarget } from '@/types';

export interface FormSection {
  /** 0-based section index */
  index: number;
  /** Stable identifier: '__section_0__' when fields precede the first section_header, else header.field_key */
  key: string;
  /** The section_header field that starts this section (null for implicit leading section) */
  header: FormField | null;
  /** Non-header fields inside this section */
  fields: FormField[];
}

export type NextSectionResolution =
  | { type: 'section'; index: number }
  | { type: 'submit' };

/**
 * Splits a flat ordered array of FormField into logical sections separated by `section_header` fields.
 */
export function splitFieldsIntoSections(fields: FormField[]): FormSection[] {
  const sections: FormSection[] = [];
  let current: FormSection | null = null;

  for (const field of fields) {
    if (field.field_type === 'section_header') {
      current = {
        index: sections.length,
        key: field.field_key,
        header: field,
        fields: [],
      };
      sections.push(current);
    } else {
      if (!current) {
        current = {
          index: sections.length,
          key: '__section_0__',
          header: null,
          fields: [],
        };
        sections.push(current);
      }
      current.fields.push(field);
    }
  }

  return sections;
}

/**
 * Returns true if the form has at least 2 sections and any field or section header
 * defines conditional section branching or an explicit after-section jump.
 * Forms without branching continue rendering as a single scrolling page.
 */
export function hasActiveBranching(fields: FormField[]): boolean {
  const sections = splitFieldsIntoSections(fields);
  if (sections.length < 2) {
    // Even with 1 section, check if any option explicitly jumps to 'submit' isn't needed
    return false;
  }

  for (const field of fields) {
    if (field.field_type === 'section_header') {
      const after = field.validation?.after_section as SectionJumpTarget | undefined;
      if (after && after !== 'next') return true;
    }
    if (field.field_type === 'radio' || field.field_type === 'select') {
      if (field.validation?.enable_branching) return true;
      if (
        Array.isArray(field.options) &&
        field.options.some((opt) => opt.next_section && opt.next_section !== 'next')
      ) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Resolves where to navigate next after completing `currentSectionIndex` given current `answers`.
 * Priority:
 * 1. Selected answer's `next_section` on a branching `radio` or `select` field in this section.
 * 2. Section header's `validation.after_section`.
 * 3. Sequential next section, or `'submit'` if at the last section.
 */
export function resolveNextSection(
  sections: FormSection[],
  currentSectionIndex: number,
  answers: Record<string, any>
): NextSectionResolution {
  const current = sections[currentSectionIndex];
  if (!current) return { type: 'submit' };

  const resolveTarget = (target?: SectionJumpTarget | null): NextSectionResolution | null => {
    if (!target || target === 'next') return null;
    if (target === 'submit') return { type: 'submit' };
    const idx = sections.findIndex((s) => s.key === target);
    if (idx !== -1 && idx !== currentSectionIndex) {
      return { type: 'section', index: idx };
    }
    return null;
  };

  // 1. Check branching choice fields in current section (last matched branching field wins)
  let answerJump: NextSectionResolution | null = null;
  for (const field of current.fields) {
    if (
      (field.field_type === 'radio' || field.field_type === 'select') &&
      Array.isArray(field.options)
    ) {
      const val = answers[field.field_key];
      if (typeof val === 'string' && val.length > 0) {
        const matchedOpt = field.options.find((o) => o.value === val);
        const resolved = resolveTarget(matchedOpt?.next_section);
        if (resolved) {
          answerJump = resolved;
        }
      }
    }
  }
  if (answerJump) return answerJump;

  // 2. Check section header's explicit after_section action
  const afterSection = current.header?.validation?.after_section as SectionJumpTarget | undefined;
  const headerJump = resolveTarget(afterSection);
  if (headerJump) return headerJump;

  // 3. Default sequential progression
  if (currentSectionIndex + 1 < sections.length) {
    return { type: 'section', index: currentSectionIndex + 1 };
  }

  return { type: 'submit' };
}
