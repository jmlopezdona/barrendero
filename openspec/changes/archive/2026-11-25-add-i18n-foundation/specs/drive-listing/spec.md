## MODIFIED Requirements

### Requirement: Listar las unidades montadas
El sistema SHALL listar las unidades montadas con su nombre, tipo, sistema de ficheros, tamaño total, espacio usado y espacio libre (RF-DRV-1). Cada unidad MUST tener un identificador estable mientras siga montada en el mismo punto de montaje.

#### Scenario: Unidades en macOS
- **WHEN** en macOS están montados el disco de arranque, un SSD externo en exFAT y una carpeta compartida por SMB
- **THEN** la lista contiene tres unidades: «Macintosh HD» (APFS), el SSD externo (exFAT) y la unidad de red (SMB), cada una con su total, usado y libre

#### Scenario: Unidades en Windows 11
- **WHEN** en Windows 11 están montadas `C:` (NTFS), `D:` (NTFS) y una memoria USB `E:` (FAT32)
- **THEN** la lista contiene las tres unidades con su etiqueta y su letra, p. ej. «Windows (C:)», con su sistema de ficheros, total, usado y libre

#### Scenario: Unidad sin etiqueta en Windows
- **WHEN** una unidad de Windows no tiene etiqueta de volumen
- **THEN** se muestra con el nombre genérico del idioma activo y su letra: «Disco local (D:)» en español y «Local Disk (D:)» en inglés
