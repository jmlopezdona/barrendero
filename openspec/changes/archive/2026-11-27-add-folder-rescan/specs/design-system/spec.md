# Spec Delta

## ADDED Requirements

### Requirement: Barra de progreso indeterminada
La barra de progreso SHALL ofrecer una variante indeterminada, para un trabajo sin total con el que medir el avance (volver a analizar una carpeta, que puede haber encogido o crecido): un segmento de un tercio de la barra que la recorre en bucle con la duración de `motion.shimmer`, con el rol `progressbar` y su nombre accesible, pero sin `aria-valuenow`, `aria-valuemin` ni `aria-valuemax`. Con «reducir movimiento» el segmento MUST quedarse quieto.

#### Scenario: Volviendo a analizar una carpeta
- **WHEN** el diálogo «Volviendo a analizar «Library»» muestra la barra indeterminada
- **THEN** un segmento recorre la barra y el lector de pantalla la anuncia por su nombre, sin porcentaje

#### Scenario: Reducir movimiento en macOS y Windows 11
- **WHEN** el sistema tiene activa la reducción de movimiento
- **THEN** el segmento se queda quieto a la izquierda de la mitad de la barra, como en la mesa 3.84
