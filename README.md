# Simulador de decisiones

Juego de negocio para practicar decisiones con datos. Diriges una empresa de software durante ocho trimestres y compites con tres rivales automáticos por los mismos clientes.

**[Jugar](https://gonzalezulises.github.io/simulador-decisiones/)**

![Resultado de un trimestre](docs/captura.png)

## Cómo se juega

En cada trimestre decides:

- **Precio:** $100, $200, $350 o $500 al mes por cliente.
- **Producto y marca:** cómo repartes $500,000. Cada tramo de inversión rinde menos que el anterior.
- **Estudio de mercado:** cuesta $30,000 y muestra qué valora cada segmento.
- **Pronóstico:** cuántos clientes esperas. Al final ves tu error medio.

Gana la empresa que valga más: margen acumulado + clientes × precio × 12 meses.

## Uso en clase

Agrega `?semilla=42` a la dirección y todo el grupo enfrentará el mismo mercado. Las diferencias en el resultado vienen de las decisiones, no de la suerte.

## Cómo funciona

Cada cliente elige empresa según un modelo logit multinomial:

```
utilidad = peso_precio · precio + peso_producto · producto + peso_marca · marca + clientela_previa + azar
```

- Los pesos cambian por segmento.
- Si todas las empresas invierten en lo mismo, esa inversión rinde hasta 30 % menos.
- El azar depende solo de la semilla y del trimestre.

El modelo completo está en [`engine.js`](engine.js), sin dependencias. Es una versión reducida de un simulador para equipos.

## Ejecutar

```bash
npm start   # http://localhost:8080
npm test    # requiere Node 22 o posterior
```

Las pruebas comprueban la aritmética del mercado y el equilibrio del juego: ninguna de las estrategias fijas probadas gana 80 de 100 partidas.

Empresas, clientes y montos son ficticios.

## Licencia

[MIT](LICENSE) © 2026 Ulises González
