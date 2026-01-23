// Catálogo de Régimen Fiscal del SAT México
// Basado en el catálogo oficial c_RegimenFiscal del SAT

export interface TaxRegime {
  code: string;
  name: string;
  personType: 'fisica' | 'moral' | 'ambos';
}

export const TAX_REGIMES: TaxRegime[] = [
  // Regímenes para Personas Morales
  { code: '601', name: 'General de Ley Personas Morales', personType: 'moral' },
  { code: '603', name: 'Personas Morales con Fines no Lucrativos', personType: 'moral' },
  { code: '607', name: 'Régimen de Enajenación o Adquisición de Bienes', personType: 'ambos' },
  { code: '609', name: 'Consolidación', personType: 'moral' },
  { code: '620', name: 'Sociedades Cooperativas de Producción que optan por diferir sus ingresos', personType: 'moral' },
  { code: '622', name: 'Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras', personType: 'moral' },
  { code: '623', name: 'Opcional para Grupos de Sociedades', personType: 'moral' },
  { code: '624', name: 'Coordinados', personType: 'moral' },
  { code: '628', name: 'Hidrocarburos', personType: 'moral' },
  
  // Regímenes para Personas Físicas
  { code: '605', name: 'Sueldos y Salarios e Ingresos Asimilados a Salarios', personType: 'fisica' },
  { code: '606', name: 'Arrendamiento', personType: 'fisica' },
  { code: '608', name: 'Demás ingresos', personType: 'fisica' },
  { code: '610', name: 'Residentes en el Extranjero sin Establecimiento Permanente en México', personType: 'ambos' },
  { code: '611', name: 'Ingresos por Dividendos (socios y accionistas)', personType: 'fisica' },
  { code: '612', name: 'Personas Físicas con Actividades Empresariales y Profesionales', personType: 'fisica' },
  { code: '614', name: 'Ingresos por intereses', personType: 'fisica' },
  { code: '615', name: 'Régimen de los ingresos por obtención de premios', personType: 'fisica' },
  { code: '616', name: 'Sin obligaciones fiscales', personType: 'ambos' },
  { code: '621', name: 'Incorporación Fiscal', personType: 'fisica' },
  { code: '625', name: 'Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas', personType: 'fisica' },
  { code: '626', name: 'Régimen Simplificado de Confianza', personType: 'ambos' },
];

export const getRegimesByPersonType = (personType: 'fisica' | 'moral'): TaxRegime[] => {
  return TAX_REGIMES.filter(
    regime => regime.personType === personType || regime.personType === 'ambos'
  );
};

// Validación de RFC según tipo de persona
export const validateRFC = (rfc: string, personType: 'fisica' | 'moral'): { valid: boolean; message: string } => {
  if (!rfc || rfc.trim() === '') {
    return { valid: true, message: '' }; // RFC es opcional
  }

  const cleanRFC = rfc.trim().toUpperCase();
  
  if (personType === 'fisica') {
    // Persona Física: 13 caracteres
    // AAAA (4 letras) + 000000 (6 números) + XXX (3 alfanuméricos)
    if (cleanRFC.length !== 13) {
      return { valid: false, message: 'El RFC de Persona Física debe tener 13 caracteres' };
    }
    
    const fisicaRegex = /^[A-ZÑ&]{4}[0-9]{6}[A-Z0-9]{3}$/;
    if (!fisicaRegex.test(cleanRFC)) {
      return { 
        valid: false, 
        message: 'Formato inválido. Persona Física: 4 letras + 6 números + 3 alfanuméricos' 
      };
    }
  } else {
    // Persona Moral: 12 caracteres
    // AAA (3 letras) + 000000 (6 números) + XXX (3 alfanuméricos)
    if (cleanRFC.length !== 12) {
      return { valid: false, message: 'El RFC de Persona Moral debe tener 12 caracteres' };
    }
    
    const moralRegex = /^[A-ZÑ&]{3}[0-9]{6}[A-Z0-9]{3}$/;
    if (!moralRegex.test(cleanRFC)) {
      return { 
        valid: false, 
        message: 'Formato inválido. Persona Moral: 3 letras + 6 números + 3 alfanuméricos' 
      };
    }
  }

  return { valid: true, message: '' };
};

// Estados de México
export const MEXICAN_STATES = [
  'Aguascalientes',
  'Baja California',
  'Baja California Sur',
  'Campeche',
  'Chiapas',
  'Chihuahua',
  'Ciudad de México',
  'Coahuila',
  'Colima',
  'Durango',
  'Estado de México',
  'Guanajuato',
  'Guerrero',
  'Hidalgo',
  'Jalisco',
  'Michoacán',
  'Morelos',
  'Nayarit',
  'Nuevo León',
  'Oaxaca',
  'Puebla',
  'Querétaro',
  'Quintana Roo',
  'San Luis Potosí',
  'Sinaloa',
  'Sonora',
  'Tabasco',
  'Tamaulipas',
  'Tlaxcala',
  'Veracruz',
  'Yucatán',
  'Zacatecas',
];
