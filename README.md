# Cecilia Contra o Mundo

Arcade 2D cooperativo para dois. Um abre a sala, o outro entra com o código, vocês escolhem a sessão (o mapa) e jogam juntos.

## Como abrir

```bash
npm install
npm start
```

O terminal mostra o endereço deste computador e o da rede.

- Quem hospeda abre `http://localhost:3000`
- Na mesma rede, a outra pessoa abre `http://IP-DA-REDE:3000`
- Criem a sala, copiem o link ou digitem o código de 4 letras

Os dois usam o mesmo teclado, cada um no próprio computador:

| Tecla | Ação |
| --- | --- |
| WASD ou setas | Andar (cima e baixo entram no plano) |
| Espaço | Pular |
| J ou Z | Atacar (combo de 3; o último lança) |
| K ou X | Defender |
| L ou C | Persona (Estouro / Maré da Luma) |
| Shift | Disparada |
| F | Ataque total, quando a barra enche |
| M | Liga ou desliga o som |

Se um cair, o outro chega perto e aperta **J** para levantar. Pão na chapa recupera vida, café recupera persona. Os dois passam por cima.

## Sessões

1. Metrô da Meia-Noite
2. Calçada 25
3. Beco sem Saída
4. Andar do Tabuleiro
