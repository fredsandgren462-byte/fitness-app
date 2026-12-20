/**
 * Citations behind every default (shown in About). Citations are proper references and are not
 * translated; `usedFor` is a short English label (translated in Phase 7 with the rest of the UI).
 */
export const SOURCES = [
  {
    id: 'mifflin1990',
    usedFor: 'Resting energy (BMR)',
    citation:
      'Mifflin MD, St Jeor ST, et al. A new predictive equation for resting energy expenditure in healthy individuals. Am J Clin Nutr. 1990.',
  },
  {
    id: 'morton2018',
    usedFor: 'Protein 1.6–2.2 g/kg',
    citation:
      'Morton RW, et al. A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains in muscle mass and strength in healthy adults. Br J Sports Med. 2018.',
  },
  {
    id: 'helms2014',
    usedFor: 'Higher protein and slower loss while dieting',
    citation:
      'Helms ER, Zinn C, Rowlands DS, Brown SR. A systematic review of dietary protein during caloric restriction in resistance trained lean athletes: a case for higher intakes. Int J Sport Nutr Exerc Metab. 2014.',
  },
  {
    id: 'iraki2019',
    usedFor: 'Rate of gain while building muscle',
    citation:
      'Iraki J, Fitschen P, Espinar S, Helms E. Nutrition recommendations for bodybuilders in the off-season: a narrative review. Sports. 2019.',
  },
  {
    id: 'hall2008',
    usedFor: '≈7,700 kcal per kg of body weight (an approximation)',
    citation:
      'Hall KD. What is the required energy deficit per unit weight loss? Int J Obes. 2008.',
  },
  {
    id: 'fao2003',
    usedFor: 'Energy per gram of protein, carbs and fat (4/4/9)',
    citation:
      'FAO. Food energy – methods of analysis and conversion factors. FAO Food and Nutrition Paper 77. 2003.',
  },
] as const;
