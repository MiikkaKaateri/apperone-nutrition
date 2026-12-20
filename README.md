# Apperone Nutrition

Suomenkielinen, puhelimeen asennettava ruokapäiväkirja. Avaa [sovellus](https://miikkakaateri.github.io/apperone-nutrition/) verkkoyhteydellä ja odota, että asetuksissa lukee **Valmis offline-käyttöön**.

- iPhone: Safari → Jaa → Lisää Koti-valikkoon.
- Android: Chrome → ⋮ → Lisää aloitusnäyttöön → Asenna.

Valitse päivä ja treeni tai lepo. Avaa ateria sen nimestä ja kuittaa syödyt ruoat ympyrästä. Muokatut määrät ja vaihdot vaikuttavat päivän toteumaan, eivät suunnitelman vertailuarvoihin. Riisi, liha ja kala merkitään kypsinä. Valmistus-näkymässä voit mitata erän todellisen kypsennyskertoimen. Kauppalista laskee vastaavat raaka- tai kuivapainot.

Lisää aterialle ruokia valinnalla **+ Lisää ruoka** tai valitse **+ Kirjaa muu syöminen**. **Muokkaa** vaihtaa tai poistaa yksittäisen merkinnän valitulta päivältä. Omia ruokia voi luoda myös kirjauksen yhteydessä. **Asetukset → Omat ruoat** muuttaa luetteloa, ei aiempia kirjauksia. Varmuuskopio sisältää myös omat ruoat; aiemmat varmuuskopiot voi edelleen palauttaa.

Kehitys vertaa seitsemän päivän jaksoja valittuun päivään asti. Energian vertailussa huomioidaan vain kokonaan kuitatut päivät. Arviot eivät muuta ruokapohjaa.

## Tallennus ja päivitykset

Ruokapohja on julkinen. Kirjauksia ei lähetetä palvelimelle. Ne säilyvät selaimen paikallisessa tallennustilassa avaimella `apperone-nutrition-v1`. Samassa GitHub Pages -verkkotunnuksessa toimivat sivut jakavat selaimen tallennustilan. JSON-varmuuskopio sisältää omat tiedot salaamattomina; pidä se yksityisenä. Palautus korvaa nykyiset Nutrition-tiedot.

Staattinen sovellus ei tarvitse koontivaihetta. Tarjoile hakemisto paikallisesti HTTP-palvelimella localhost-osoitteessa tai HTTPS:n kautta. Muutosten yhteydessä päivitä `sw.js`:n välimuistiversio ja tarvittaessa tiedostoluettelo. Jos selaimen välimuisti tyhjenee, avaa sovellus verkossa uudelleen.
