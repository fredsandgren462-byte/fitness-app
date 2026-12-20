import type { TFunction } from 'i18next';
import type { GuardrailNote, TargetReason } from '@/domain/energy/targets';
import type { Formatters } from '@/i18n/format';

/** A t() that can resolve both targets: and common: keys. */
export type TargetsT = TFunction<['targets', 'common']>;

const signed = (format: Formatters, n: number) =>
  n > 0 ? `+${format.number(n)}` : format.number(n);

/** Turns a domain explanation step into a sentence in the user's language. */
export function reasonText(t: TargetsT, format: Formatters, r: TargetReason): string {
  switch (r.code) {
    case 'bmr_mifflin':
      return t(
        r.sex === 'unspecified'
          ? 'targets:reason.bmr_mifflin_unspecified'
          : 'targets:reason.bmr_mifflin',
        {
          bmr: format.number(r.bmrKcal),
          weight: format.decimal(r.weightKg),
          height: format.decimal(r.heightCm),
          age: r.ageYears,
        },
      );
    case 'tdee_activity':
      return t('targets:reason.tdee_activity', {
        tdee: format.number(r.tdeeKcal),
        factor: format.decimal(r.factor, 3),
        activity: t(`common:activity.${r.activity}.label`),
      });
    case 'goal_rate':
      return r.ratePctPerWeek === 0
        ? t('targets:reason.goal_rate_maintain', { goal: t(`common:goal.${r.goal}.label`) })
        : t('targets:reason.goal_rate_change', {
            goal: t(`common:goal.${r.goal}.label`),
            rate: format.decimal(r.ratePctPerWeek, 2),
            kg: format.decimal(r.kgPerWeek, 2),
            delta: signed(format, r.deltaKcal),
          });
    case 'protein_per_kg':
      return t('targets:reason.protein_per_kg', {
        gPerKg: format.decimal(r.gPerKg, 1),
        weight: format.decimal(r.weightKg),
        protein: format.number(r.proteinG),
      });
    case 'fat_pct':
      return t('targets:reason.fat_pct', {
        pct: format.decimal(r.pct),
        fat: format.number(r.fatG),
      });
    case 'carbs_remainder':
      return t('targets:reason.carbs_remainder', { carbs: format.number(r.carbsG) });
  }
}

export function noteText(t: TargetsT, format: Formatters, n: GuardrailNote): string {
  switch (n.code) {
    case 'deficit_capped':
      return t('targets:note.deficit_capped', {
        capped: format.number(n.cappedKcal),
        max: n.maxDeficitPct,
      });
    case 'bmr_floor':
      return t('targets:note.bmr_floor', { bmr: format.number(n.bmrKcal) });
    case 'below_bmr_override':
      return t('targets:note.below_bmr_override', { bmr: format.number(n.bmrKcal) });
    case 'fat_reduced_to_floor':
      return t('targets:note.fat_reduced_to_floor', { from: n.fromPct, to: n.toPct });
    case 'carbs_floored':
      return t('targets:note.carbs_floored', { over: format.number(n.overshootKcal) });
  }
}
