import { DollarSign, Calculator, GraduationCap, Target, FileText, Briefcase, Lightbulb, Settings } from 'lucide-react';

/** Ícone de cada macroárea. Usado na barra lateral e no Dashboard (antes cada um tinha a sua lista). */
export const getIconForMacroArea = (name: string) => {
  switch (name) {
    case 'Estudo de Viabilidade Econômica': return DollarSign;
    case 'Contábil': return Calculator;
    case 'Cursos': return GraduationCap;
    case 'Estudo de Competitividade': return Target;
    case 'Competitividade': return FileText;
    case 'Projetos': return Briefcase;
    case 'PPB': return Lightbulb;
    default: return Settings;
  }
};
