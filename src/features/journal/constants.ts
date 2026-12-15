import { Annoyed, Frown, Laugh, Meh, Smile, type LucideIcon } from 'lucide-react';

export const MOODS: { value: 1 | 2 | 3 | 4 | 5; label: string; icon: LucideIcon }[] = [
  { value: 1, label: 'Muy mal', icon: Frown },
  { value: 2, label: 'Mal', icon: Annoyed },
  { value: 3, label: 'Normal', icon: Meh },
  { value: 4, label: 'Bien', icon: Smile },
  { value: 5, label: 'Excelente', icon: Laugh },
];

export const ENERGY_LABELS = ['Agotado', 'Baja', 'Media', 'Buena', 'A tope'];

export const EMOTIONS: { id: string; label: string; tone: 'luz' | 'sombra' }[] = [
  { id: 'agradecido', label: 'Agradecido', tone: 'luz' },
  { id: 'tranquilo', label: 'Tranquilo', tone: 'luz' },
  { id: 'motivado', label: 'Motivado', tone: 'luz' },
  { id: 'feliz', label: 'Feliz', tone: 'luz' },
  { id: 'enfocado', label: 'Enfocado', tone: 'luz' },
  { id: 'creativo', label: 'Creativo', tone: 'luz' },
  { id: 'orgulloso', label: 'Orgulloso', tone: 'luz' },
  { id: 'esperanzado', label: 'Esperanzado', tone: 'luz' },
  { id: 'cansado', label: 'Cansado', tone: 'sombra' },
  { id: 'ansioso', label: 'Ansioso', tone: 'sombra' },
  { id: 'estresado', label: 'Estresado', tone: 'sombra' },
  { id: 'triste', label: 'Triste', tone: 'sombra' },
  { id: 'frustrado', label: 'Frustrado', tone: 'sombra' },
  { id: 'disperso', label: 'Disperso', tone: 'sombra' },
  { id: 'solo', label: 'Solo', tone: 'sombra' },
  { id: 'enojado', label: 'Enojado', tone: 'sombra' },
];
