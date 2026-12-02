const { z } = require('zod');

const createSchema = z.object({
  nombre: z.string().min(1).max(200),
  etapa: z.number().int().nullable().optional(),
  proyecto_id: z.number().int(),
  // Código de obra del SGC: letra del proyecto, E + etapa, guion y 3 dígitos (ej. BE3-111). Vacío = sin código.
  codigo: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]E\d-\d{3}$/, 'El código de obra va como BE3-111: letra del proyecto, E y etapa, guion y 3 dígitos')
    .nullable()
    .optional()
    .or(z.literal('').transform(() => null)),
});

const updateSchema = createSchema.partial();

const usuariosSchema = z.object({
  usuario_ids: z.array(z.number().int()),
  categoria: z.enum(['DIRECTA', 'INDIRECTA']),
});

module.exports = { createSchema, updateSchema, usuariosSchema };
