import type { BaseThemeColors } from './themeColors';

/** The built-in themes: three base colors each; everything else is derived by generateTheme(). */
export const BASE_THEMES: Record<string, BaseThemeColors> = {
  // Neutral
  default: { primary: 'hsl(217 71% 53%)', background: 'hsl(0 0% 100%)', foreground: 'hsl(240 10% 3.9%)' },
  'default light': { primary: 'hsl(217 91% 60%)', background: 'hsl(0 0% 98%)', foreground: 'hsl(240 10% 3.9%)' },
  'default soft': { primary: 'hsl(217 71% 53%)', background: 'hsl(0 0% 98%)', foreground: 'hsl(240 6% 10%)' },
  'default warm': { primary: 'hsl(217 71% 53%)', background: 'hsl(48 20% 96%)', foreground: 'hsl(240 10% 4%)' },
  'default cool': { primary: 'hsl(217 71% 53%)', background: 'hsl(210 40% 97%)', foreground: 'hsl(215 16% 4%)' },
  'slate modern': { primary: 'hsl(215 20% 35%)', background: 'hsl(210 40% 98%)', foreground: 'hsl(222 47% 11%)' },
  'slate deep': { primary: 'hsl(215 25% 27%)', background: 'hsl(210 40% 98%)', foreground: 'hsl(222 47% 11%)' },
  'slate medium': { primary: 'hsl(215 16% 47%)', background: 'hsl(210 40% 98%)', foreground: 'hsl(215 25% 27%)' },
  'slate light': { primary: 'hsl(215 14% 34%)', background: 'hsl(210 40% 98%)', foreground: 'hsl(215 20% 35%)' },
  'slate muted': { primary: 'hsl(215 16% 47%)', background: 'hsl(214 32% 98%)', foreground: 'hsl(222 47% 11%)' },

  // Warm
  'amber minimal': { primary: 'hsl(25 95% 53%)', background: 'hsl(48 100% 99%)', foreground: 'hsl(20 14% 16%)' },
  'amber rich': { primary: 'hsl(35 100% 45%)', background: 'hsl(45 100% 96%)', foreground: 'hsl(30 50% 20%)' },
  'amber soft': { primary: 'hsl(40 90% 60%)', background: 'hsl(50 100% 97%)', foreground: 'hsl(35 30% 25%)' },
  'amber glow': { primary: 'hsl(20 100% 50%)', background: 'hsl(40 100% 98%)', foreground: 'hsl(15 60% 15%)' },
  'amber earth': { primary: 'hsl(30 70% 40%)', background: 'hsl(35 50% 94%)', foreground: 'hsl(25 40% 20%)' },
  'sunset orange': { primary: 'hsl(17 88% 40%)', background: 'hsl(24 100% 97%)', foreground: 'hsl(17 88% 20%)' },
  'sunset deep': { primary: 'hsl(10 95% 45%)', background: 'hsl(20 90% 95%)', foreground: 'hsl(5 70% 25%)' },
  'sunset bright': { primary: 'hsl(25 100% 55%)', background: 'hsl(30 100% 96%)', foreground: 'hsl(20 60% 22%)' },
  'sunset coral': { primary: 'hsl(14 85% 50%)', background: 'hsl(25 80% 96%)', foreground: 'hsl(10 65% 23%)' },
  'sunset muted': { primary: 'hsl(20 60% 45%)', background: 'hsl(28 70% 95%)', foreground: 'hsl(18 50% 25%)' },

  // Cool
  'ocean blue': { primary: 'hsl(199 89% 48%)', background: 'hsl(205 100% 98%)', foreground: 'hsl(205 100% 15%)' },
  'ocean deep': { primary: 'hsl(210 100% 35%)', background: 'hsl(210 80% 96%)', foreground: 'hsl(215 85% 18%)' },
  'ocean sky': { primary: 'hsl(195 100% 60%)', background: 'hsl(200 100% 97%)', foreground: 'hsl(200 70% 20%)' },
  'ocean bright': { primary: 'hsl(190 95% 55%)', background: 'hsl(195 90% 96%)', foreground: 'hsl(195 80% 22%)' },
  'ocean mist': { primary: 'hsl(180 70% 50%)', background: 'hsl(185 60% 95%)', foreground: 'hsl(185 65% 23%)' },
  'teal breeze': { primary: 'hsl(162 73% 46%)', background: 'hsl(165 84% 98%)', foreground: 'hsl(166 76% 15%)' },
  'teal deep': { primary: 'hsl(170 100% 30%)', background: 'hsl(170 70% 95%)', foreground: 'hsl(173 80% 18%)' },
  'teal fresh': { primary: 'hsl(155 85% 50%)', background: 'hsl(160 75% 96%)', foreground: 'hsl(160 70% 20%)' },
  'teal aqua': { primary: 'hsl(175 80% 55%)', background: 'hsl(178 65% 96%)', foreground: 'hsl(178 75% 22%)' },
  'teal light': { primary: 'hsl(168 65% 60%)', background: 'hsl(170 55% 97%)', foreground: 'hsl(170 60% 25%)' },
  'indigo night': { primary: 'hsl(239 84% 67%)', background: 'hsl(239 84% 97%)', foreground: 'hsl(237 84% 20%)' },
  'indigo deep': { primary: 'hsl(250 100% 45%)', background: 'hsl(248 80% 96%)', foreground: 'hsl(252 70% 20%)' },
  'indigo bright': { primary: 'hsl(235 90% 70%)', background: 'hsl(238 75% 97%)', foreground: 'hsl(240 65% 22%)' },
  'indigo royal': { primary: 'hsl(245 85% 58%)', background: 'hsl(244 70% 96%)', foreground: 'hsl(246 75% 23%)' },
  'indigo soft': { primary: 'hsl(230 70% 65%)', background: 'hsl(232 60% 97%)', foreground: 'hsl(235 55% 28%)' },

  // Green
  'forest green': { primary: 'hsl(142 71% 45%)', background: 'hsl(138 76% 97%)', foreground: 'hsl(140 100% 10%)' },
  'forest deep': { primary: 'hsl(150 100% 25%)', background: 'hsl(145 60% 95%)', foreground: 'hsl(148 80% 15%)' },
  'forest bright': { primary: 'hsl(135 80% 55%)', background: 'hsl(138 70% 96%)', foreground: 'hsl(140 75% 18%)' },
  'forest sage': { primary: 'hsl(125 45% 50%)', background: 'hsl(130 40% 95%)', foreground: 'hsl(128 50% 22%)' },
  'forest lime': { primary: 'hsl(80 70% 45%)', background: 'hsl(85 60% 94%)', foreground: 'hsl(82 65% 20%)' },
  'emerald city': { primary: 'hsl(160 84% 39%)', background: 'hsl(152 81% 96%)', foreground: 'hsl(151 55% 15%)' },
  'emerald deep': { primary: 'hsl(165 100% 30%)', background: 'hsl(160 70% 95%)', foreground: 'hsl(163 75% 18%)' },
  'emerald bright': { primary: 'hsl(155 90% 50%)', background: 'hsl(157 75% 96%)', foreground: 'hsl(156 70% 20%)' },
  'emerald light': { primary: 'hsl(150 70% 55%)', background: 'hsl(153 60% 96%)', foreground: 'hsl(152 65% 22%)' },
  'emerald mint': { primary: 'hsl(145 60% 60%)', background: 'hsl(148 50% 97%)', foreground: 'hsl(147 55% 25%)' },

  // Purple
  'clay morphism': { primary: 'hsl(258 90% 66%)', background: 'hsl(30 20% 96%)', foreground: 'hsl(20 10% 15%)' },
  'clay deep': { primary: 'hsl(265 100% 55%)', background: 'hsl(32 22% 95%)', foreground: 'hsl(22 15% 18%)' },
  'clay light': { primary: 'hsl(250 80% 75%)', background: 'hsl(28 18% 97%)', foreground: 'hsl(18 12% 20%)' },
  'clay warm': { primary: 'hsl(270 85% 60%)', background: 'hsl(35 28% 96%)', foreground: 'hsl(25 16% 17%)' },
  'clay bright': { primary: 'hsl(255 95% 65%)', background: 'hsl(30 20% 95%)', foreground: 'hsl(20 18% 12%)' },
  'purple haze': { primary: 'hsl(271 81% 56%)', background: 'hsl(270 100% 98%)', foreground: 'hsl(277 92% 20%)' },
  'purple deep': { primary: 'hsl(285 100% 45%)', background: 'hsl(275 80% 96%)', foreground: 'hsl(280 85% 18%)' },
  'purple bright': { primary: 'hsl(265 95% 68%)', background: 'hsl(268 85% 97%)', foreground: 'hsl(272 80% 22%)' },
  'purple royal': { primary: 'hsl(278 85% 52%)', background: 'hsl(273 75% 97%)', foreground: 'hsl(276 80% 20%)' },
  'purple glow': { primary: 'hsl(260 75% 65%)', background: 'hsl(265 70% 97%)', foreground: 'hsl(268 70% 23%)' },
  'lavender dream': { primary: 'hsl(258 90% 66%)', background: 'hsl(250 100% 98%)', foreground: 'hsl(250 91% 20%)' },
  'lavender deep': { primary: 'hsl(255 100% 50%)', background: 'hsl(248 80% 96%)', foreground: 'hsl(252 75% 22%)' },
  'lavender light': { primary: 'hsl(245 75% 72%)', background: 'hsl(248 70% 97%)', foreground: 'hsl(250 65% 24%)' },
  'lavender soft': { primary: 'hsl(262 65% 68%)', background: 'hsl(252 60% 97%)', foreground: 'hsl(256 55% 28%)' },
  'lavender mist': { primary: 'hsl(240 55% 70%)', background: 'hsl(245 50% 97%)', foreground: 'hsl(248 50% 26%)' },

  // Pink/Red
  'rose garden': { primary: 'hsl(346 77% 50%)', background: 'hsl(351 100% 98%)', foreground: 'hsl(343 88% 20%)' },
  'rose deep': { primary: 'hsl(355 90% 45%)', background: 'hsl(0 75% 96%)', foreground: 'hsl(350 85% 18%)' },
  'rose bright': { primary: 'hsl(340 85% 60%)', background: 'hsl(345 80% 97%)', foreground: 'hsl(342 75% 22%)' },
  'rose soft': { primary: 'hsl(350 70% 65%)', background: 'hsl(352 65% 97%)', foreground: 'hsl(348 65% 24%)' },
  'rose blush': { primary: 'hsl(330 80% 55%)', background: 'hsl(328 70% 96%)', foreground: 'hsl(332 75% 23%)' },
};
