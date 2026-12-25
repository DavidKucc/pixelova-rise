Zkoušky skutečných modulů hry bez prohlížeče a bez Firebase (Node 26), stav k verzi 240. Spouštějí se z téhle složky.
Hru berou z `C:/moje gamesa`, jinou kopii určí proměnná `HRA`, číslo verze z `?v=` proměnná `VER`. Zápas trvá asi 6 sekund
výpočtu, proto se velké vzorky pouštějí po částech naráz a výstup každé části jde do souboru `jméno.číslo.txt`.

## Pravidla (vypisují OK nebo CHYBA)

- `node z1.mjs` zápas: mapa, ceny dolů, body za místa, obléhání, návrat domů, území
- `node z4.mjs` boj a krajina: zakopání, kleště, les, bažina, hory
- `node z5.mjs` strážci, zlaté žíly, úkryt v lese, strop vojáků, vesnice
- `node z6.mjs` armáda na místě se pustí do nepřítele vedle, strážci stojí dokola, cesty jsou souměrné
- `node t1.mjs 240 0` (až `3`) zdi a úzký průchod, `node t3b.mjs 1` 30 výprav po mapě 1, `node t5.mjs 240` doly, obléhání, slučování, `node t6.mjs 240` rychlost
- `node b1.mjs celne` jedna bitva proti tabulce z reportu, bez parametru vypíše seznam situací

## Mapa a cesty

- `node m1.mjs 1 8 > m.0.txt`, potom `node m1s.mjs m` souměrnost, dostupnost, šířka průsmyků
- `node cesty_strana.mjs` jsou cesty z protějších rohů stejně dlouhé?
- `node straze.mjs 1` kolik náhodných tras na mapě 1 zbytečně vede kolem strážců

## Celé zápasy počítačů

- `bash zapasy.sh jmeno 1 112` 112 zápasů naráz ve 14 procesech, rovnou sečte (délka, kdo vyhrál, změny vedení)
- `bash varianta.sh jmeno 's/…/…/'` kopie hry s jiným nastavením, pak `bash zapasy.sh jmeno 1 112 v_jmeno`
- `node ctyri.mjs 1 6 4 > c.0.txt`, potom `node c4s.cjs c` čtyři hráči (nebo `3`), výhry podle rohu
- `node strana12.mjs 1 32 > s.0.txt`, potom `node strana12s.cjs s` a `node index.cjs s` co má navíc roh a co číslo hráče
- `node strana9.mjs 1 6 > wa.0.txt`, potom `node wa_s.cjs` zrcadlové pochody
- `node boj_strana.mjs 1 8 > bs.0.txt`, potom `node boj_s.cjs` tatáž bitva zrcadlově a s prohozenými hráči
- `node e1.mjs 1 12 > e.0.txt`, potom `node e1s.mjs e` a `node lead.mjs e` ekonomika po minutách a co znamená náskok
- `s1` a `s1s` strážci, `v1` a `v1s` žíly, `x1` a `x1s` strop vojáků a úkryty, stejným způsobem

## Jednoduché lidské taktiky proti počítači

- `node drzitel.mjs 1 4 3 > d.0.txt`, potom `node drzitels.cjs d` hráč jen drží tři nejbližší místa
- `node valec.mjs 1 8 > v.0.txt`, potom `node pomalys.cjs v` hráč chodí s jednou velkou armádou
- `node pomaly.mjs 1 8 8 > p.0.txt`, potom `node pomalys.cjs p` počítač, který rozhoduje osmkrát pomaleji

## Síť s napodobenou databází

- `node n1.mjs 2 1` celý zápas dvou hráčů (až čtyř), každou minutu porovná stav všech
- `node n2.mjs kratky` co se stane při potížích; dál `dlouhy`, `hostitelVypadl`, `hostitelOdesel`, `hostitelZmizel`, `odchodTri`, `pet`, `jmena`, `podvrh`, `pomaly`, `plynule`, `stara`, `verze`, `zpozdeni`, `konecVypadku`, `konecZila`
- `node server.mjs 8123 40` hra v prohlížeči s databází v paměti a zpožděním 40 ms, bez skutečného Firebase
