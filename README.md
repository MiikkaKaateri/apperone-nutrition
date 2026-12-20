# Apperone Nutrition

Suomenkielinen, puhelimeen asennettava ruokapäiväkirja. Avaa [sovellus](https://miikkakaateri.github.io/apperone-nutrition/) verkkoyhteydellä ja odota, että asetuksissa lukee **Valmis offline-käyttöön**.

- iPhone: Safari → Jaa → Lisää Koti-valikkoon.
- Android: Chrome → ⋮ → Lisää aloitusnäyttöön → Asenna.

Valitse päivä ja pohja. Avaa ateria sen nimestä ja kuittaa syödyt ruoat ympyrästä. Päivän **suunnitelma** lasketaan kaikista päivän annoksista, **syöty** vain kuitatuista ja **jäljellä** tavoitteen ja syödyn erotuksesta. Riisi, liha ja kala merkitään päiväkirjaan kypsinä.

## Päiväkirja ja suunnittelu

- **Pohjat**: luo tai kopioi pohja, järjestä ateriat ja ruoat nuolilla, muokkaa annoksia ruoan nimestä ja aseta omat tavoitteet. Tyhjä tavoite lasketaan pohjasta. Tallenna ja valitse pohja päiväkirjassa tai viikossa. Tallennetut päivät säilyttävät oman versionsa. Päiviä, joilla on kuittauksia, ei korvata.
- **+ Lisää**: hae nimellä tai merkitse suosikki tähdellä. Nimi avaa annoksen ja ravintoarvot, rivin plus kirjaa näytetyn määrän heti valitulle aterialle. Viimeksi käytetty määrä muistetaan.
- **Kopioi**: valitse lähtö- ja kohdepäivä tai eilisen pikavalinta. Kokonaisen päivän kopio sisältää myös tavoitteet, mutta ei kuittauksia eikä lähtöpäivän painoa. **Kopioi ateria** lisää ruoat kohdeaterialle poistamatta mitään.
- **Viikko**: maanantaista sunnuntaihin, oletuksena treenipohja. Kopiointi seuraavalle viikolle ohittaa jo tallennetut kohdepäivät. Viikon kauppalista huomioi todelliset annokset ja reseptit. Ostoksissa voi myös laskea määrät treeni- ja lepopäivien lukumääristä.
- **Valmistus → Reseptit**: ilmoita ainesosat, valmiin erän paino ja annosmäärä. Riisille, lihalle ja kalalle voi valita painon ennen tai jälkeen kypsennyksen. Resepti säilyttää lisäyshetken kypsennyskertoimet. Kirjaa valmis ruoka annoksina tai grammoina.
- **Tasaa makrot**: esikatsele kuittaamattomien annosten muutokset. Haku suosii pieniä käytännöllisiä askelia, rajaa muutokset 35 prosenttiin, suojaa proteiinin ja rasvan saantia eikä vähennä treenin ympärille merkittyjä annoksia treenipäivinä. Tavoitteita ei välttämättä voi saavuttaa täsmälleen. Vain hyväksyminen muuttaa valittua päivää.

Lisää aterialle ruokia valinnalla **+ Lisää ruoka** tai valitse **+ Kirjaa muu syöminen**. **Muokkaa** vaihtaa tai poistaa yksittäisen merkinnän valitulta päivältä. Omia ruokia voi luoda myös kirjauksen yhteydessä. **Asetukset → Omat ruoat** muuttaa luetteloa, ei aiempia kirjauksia. Varmuuskopio sisältää myös omat ruoat; aiemmat varmuuskopiot voi edelleen palauttaa.

Kehitys vertaa seitsemän päivän jaksoja valittuun päivään asti. Energian vertailussa huomioidaan vain kokonaan kuitatut päivät. Arviot eivät muuta ruokapohjaa.

## Tallennus ja päivitykset

Ruokapohja on julkinen. Kirjauksia ei lähetetä palvelimelle. Ne säilyvät selaimen paikallisessa tallennustilassa avaimella `apperone-nutrition-v1`. Samassa GitHub Pages -verkkotunnuksessa toimivat sivut jakavat selaimen tallennustilan. JSON-varmuuskopio sisältää omat tiedot salaamattomina; pidä se yksityisenä. Palautus korvaa nykyiset Nutrition-tiedot.

Staattinen sovellus ei tarvitse koontivaihetta. Tarjoile hakemisto paikallisesti HTTP-palvelimella localhost-osoitteessa tai HTTPS:n kautta. Muutosten yhteydessä päivitä `sw.js`:n välimuistiversio ja tarvittaessa tiedostoluettelo. Jos selaimen välimuisti tyhjenee, avaa sovellus verkossa uudelleen.
