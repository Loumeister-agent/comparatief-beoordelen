# Op een eigen server

Naast GitHub Pages kan de app op een eigen Linux-server draaien, op `127.0.0.1:3002`. Zet er zelf een privé-HTTPS-adres voor, zoals Tailscale Serve. Een timer haalt elk kwartier `main` op en bouwt opnieuw als er iets is veranderd. Lukt de build niet, dan blijft de oude versie staan.

Opdrachten staan in de browser, per webadres. Wat je op GitHub Pages hebt gemaakt, staat dus niet vanzelf op de eigen server; neem het mee met een back-up en "Bestand openen". Om dezelfde reden: verander het adres of de poort niet zomaar.

Installeren:

```sh
d=~/.local/share/comparatief-beoordelen
git clone https://github.com/Loumeister/comparatief-beoordelen "$d/checkout"
ln -s "$d"/checkout/hosting/*.service "$d"/checkout/hosting/*.timer ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user start comparatief-beoordelen-update.service
systemctl --user enable --now comparatief-beoordelen.service comparatief-beoordelen-update.timer
```

- Nu bijwerken: `systemctl --user start comparatief-beoordelen-update.service`
- Welke versie draait: `/comparatief-beoordelen/versie.txt`
- Stoppen: `systemctl --user disable --now comparatief-beoordelen.service comparatief-beoordelen-update.timer`
