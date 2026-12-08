// Canon de Clan Peluche (1.6.7): generado desde docs/enciclopedia-clan-peluche-1.6.7-completa.json. No editar a mano:
// edita la enciclopedia en el panel o el JSON y vuelve a generarlo.
// «Cargar canon» en el panel: crea las entradas que falten, actualiza solo las que siguen con un texto ANTIGUO conocido
// (LEGACY_HASHES) y deja intactas las que el propietario editó (las informa como «revisar»). Nunca se aplica solo al desplegar.
import type { KnowledgeEntry } from "./knowledge.js";

export type Seed = Omit<KnowledgeEntry, "imageIds" | "sources"> & { sources?: string };
export const CANON_VERSION = "1.6.7";
export const CANON_SEED: Seed[] = [
 {
  "id": "amistad-mone-palito",
  "name": "Amistad entre Mone y Palito",
  "aliases": [
   "Mone y Palito",
   "amistad de Mone"
  ],
  "category": "Relaciones",
  "status": "canon",
  "tags": [
   "amistad",
   "alianzas",
   "mone",
   "palito",
   "alianza"
  ],
  "description": "Mone y Palito son muy buenos amigos. Palito pertenece a su propio universo y también es aliado e integrante del Clan Peluche.",
  "relations": [
   {
    "type": "amigo de",
    "targetId": "mone"
   },
   {
    "type": "amigo de",
    "targetId": "palito"
   }
  ],
  "sources": "Canon establecido por el propietario del proyecto."
 },
 {
  "id": "antigravedad",
  "name": "Antigravedad",
  "aliases": [],
  "category": "Poderes",
  "status": "canon",
  "tags": [
   "poder original",
   "mone"
  ],
  "description": "Uno de los cuatro poderes originales de Mone. Es un poder separado, conectado por su concepto con Masa, Control del espacio y El Infinito.",
  "relations": [
   {
    "type": "poder original de",
    "targetId": "mone"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "autoridad-del-canon",
  "name": "Autoridad del canon",
  "aliases": [],
  "category": "Reglas",
  "status": "canon",
  "tags": [
   "canon",
   "reglas"
  ],
  "description": "El propietario del proyecto es la autoridad absoluta sobre el canon de Clan Peluche. Mon IA no puede modificar el canon por iniciativa propia.",
  "relations": [],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "baston-nhyoy",
  "name": "Baston Nhyoy",
  "aliases": [
   "Nhyoy"
  ],
  "category": "Artefactos",
  "status": "canon",
  "tags": [
   "baston"
  ],
  "description": "Es un baston con la capacidad de almacenar, descargar y contener y manipular cargas eléctricas y el arma actual de Mone telaraña y se clasifica de grado Galaxia.",
  "relations": [
   {
    "type": "Arma de",
    "targetId": "mone-telarana"
   }
  ],
  "sources": "Clan peluche"
 },
 {
  "id": "calamidad-alto",
  "name": "Calamidad Alto",
  "aliases": [],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rango",
   "calamidad",
   "multiversal",
   "calamidad alto",
   "mone",
   "zorry"
  ],
  "description": "Rango dentro de la categoría Calamidad. La categoría Calamidad corresponde al nivel multiversal y requiere poder destruir un multiverso. Zorry ocupa Calamidad Alto #2. Mone está registrado como Calamidad Alto ++. No se debe inferir una escala completa de subniveles o puestos adicionales más allá de los datos confirmados.",
  "relations": [
   {
    "type": "rango actual de (#2)",
    "targetId": "zorry"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "calamidad-alto-numero-2",
  "name": "Calamidad Alto #2",
  "aliases": [],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "zorry",
   "puesto 2",
   "calamidad alto"
  ],
  "description": "Puesto/rango actual indicado para Zorry: Calamidad Alto #2. Su rango anterior era Grado 4. La categoría Calamidad requiere poder destruir un multiverso. No se conocen aquí todos los puestos ni una fórmula completa de clasificación.",
  "relations": [],
  "sources": "Canon previo del proyecto; información complementaria recopilada al 8 de diciembre de 2026."
 },
 {
  "id": "clan-esponja",
  "name": "Clan Esponja",
  "aliases": [
   "Marcos",
   "esponja"
  ],
  "category": "Clanes",
  "status": "canon",
  "tags": [
   "marcos",
   "esponja"
  ],
  "description": "Es el clan de Esponja,su rey y el tiene este clan con muchos integrantes y es muy próspero",
  "relations": [
   {
    "type": "Rey es",
    "targetId": "esponja"
   }
  ],
  "sources": "Mone"
 },
 {
  "id": "clan-leon",
  "name": "Clan leon",
  "aliases": [],
  "category": "Clanes",
  "status": "canon",
  "tags": [
   "leon"
  ],
  "description": "El clan leon está dirigido por el jefe y rey del clan llamado león,y los leones son fuertes y leon le ganaria a todos los palito, melenas,esponja si estuviera al 100%",
  "relations": [],
  "sources": ""
 },
 {
  "id": "clan-melena",
  "name": "Clan Melena",
  "aliases": [],
  "category": "Clanes",
  "status": "canon",
  "tags": [
   "melenas"
  ],
  "description": "El clan Melena es un clan de las melenas de pelo y su economía está basada en pelos y los poderes de las melenas normales son pelos y pueden comprar poderes",
  "relations": [],
  "sources": ""
 },
 {
  "id": "clan-palito",
  "name": "Clan Palito",
  "aliases": [
   "ClanPalito"
  ],
  "category": "Clanes",
  "status": "canon",
  "tags": [
   "clanes",
   "palitos"
  ],
  "description": "El gran palito está gobernado por palito su rey y los palitos serían todo por salvarlo pueden hacer todo y son muy fuertes los palitos y su país tiene prosperidad y está aliado con el clan peluche y los Palitos machos estan siempre sonrojados y las hembras no",
  "relations": [],
  "sources": ""
 },
 {
  "id": "clan-peluche",
  "name": "Clan Peluche",
  "aliases": [],
  "category": "Organizaciones",
  "status": "canon",
  "tags": [
   "organizacion",
   "clan"
  ],
  "description": "Clan Peluche es una organización protectora. No es un universo.",
  "relations": [
   {
    "targetId": "mone",
    "type": "liderada por"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "clan-peluche-a-1",
  "name": "Clan Peluche-A-1",
  "aliases": [
   "A-1",
   "Peluche A-1"
  ],
  "category": "Organizaciones",
  "status": "canon",
  "tags": [
   "a-1",
   "fuerza",
   "unidad"
  ],
  "description": "Clan Peluche-A-1 es la unidad más fuerte del Clan Peluche.",
  "relations": [
   {
    "type": "unidad de",
    "targetId": "clan-peluche"
   }
  ],
  "sources": "Canon establecido por el propietario del proyecto."
 },
 {
  "id": "clan-pica-pica",
  "name": "Clan Pica Pica",
  "aliases": [],
  "category": "Clanes",
  "status": "canon",
  "tags": [],
  "description": "Clan perteneciente al Universo Marcos. No se han añadido poderes, estructura ni detalles adicionales porque no están especificados en el canon disponible.",
  "relations": [],
  "sources": "Canon previo del proyecto; información complementaria recopilada al 8 de diciembre de 2026."
 },
 {
  "id": "clan-pingui",
  "name": "Clan Pingüi",
  "aliases": [],
  "category": "Clanes",
  "status": "canon",
  "tags": [
   "pingüi",
   "dictadura",
   "debiles"
  ],
  "description": "El Clan Pingüi es un clan que es dirigido por su rey Pingüi y es un clan de grado 1 Medio y Pingüi es su combatiente mas fuerte y su economia se basa en Pingüi monedas, pero tienen un pleito con los otros clanes por afirmar ser los mas fuertes aunque eso no sea verdad y el clan mas fuerte sea el Mone o El clan peluche y actualmente es una dictadura",
  "relations": [],
  "sources": ""
 },
 {
  "id": "control-del-espacio",
  "name": "Control del espacio",
  "aliases": [],
  "category": "Poderes",
  "status": "canon",
  "tags": [
   "poder original",
   "mone",
   "espacio"
  ],
  "description": "Uno de los cuatro poderes originales de Mone. Es un poder separado, conectado por su concepto con Antigravedad, Masa y El Infinito.",
  "relations": [
   {
    "type": "poder original de",
    "targetId": "mone"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "cosmologia",
  "name": "Cosmología de Clan Peluche",
  "aliases": [
   "cosmologia",
   "jerarquia cosmologica"
  ],
  "category": "Cosmología",
  "status": "canon",
  "tags": [
   "universos",
   "multiverso",
   "cosmoverso",
   "cosmologia",
   "68,947,000"
  ],
  "description": "El número oficial comunicado por el propietario es 68,947,000 universos y sigue creciendo. La jerarquía cosmológica es: Universo → Multiverso → Cosmoverso. JUJIT es uno de los multiversos y el cosmoverso contiene los multiversos.",
  "relations": [],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "cremita",
  "name": "Cremita",
  "aliases": [
   "Primera-clase-de-lucha"
  ],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "buenos",
   "lucha",
   "maestros"
  ],
  "description": "Cremita es el septimo maestro en el clan peluche y sus tecnicas son, tecnica de crema,tecnica de Parry perfecto y su tecnica especial que el creo se llama \"Parte universos\" donde cremita se lanza a gran velocidad y toma carrera por 10 segundos y cuando esta tomando carrera en el segundo 8 junta sus manos y hace una implosion sonica y puede partir lo que este adelante suyo al hacer la implosion sonica, incluso un universo pero no a Mone ni a Zorry Ni a Mone telaraña pero si les haria un poco de daño y es el numero 1 siempre en todos los torneos que va de lucha y si todos lucharan sin usar kunan y solo con golpes y tecnicas de combate cremita le podria ganar incluso a Mone",
  "relations": [
   {
    "targetId": "clan-peluche",
    "type": "Oficio y clan"
   }
  ],
  "sources": "Clan Peluche"
 },
 {
  "id": "clan-peluche-a-b-c",
  "name": "Divisiones A, B y C",
  "aliases": [],
  "category": "Organizaciones",
  "status": "canon",
  "tags": [],
  "description": "El Clan Peluche está organizado en divisiones. La división A es la central; la B se dedica al entrenamiento; y la C brinda apoyo. Clan Peluche-A-1 es la unidad más fuerte.",
  "relations": [],
  "sources": "Canon previo del proyecto; información complementaria recopilada al 8 de diciembre de 2026."
 },
 {
  "id": "divisiones-clan-peluche",
  "name": "Divisiones A, B y C del Clan Peluche",
  "aliases": [
   "divisiones del clan",
   "A-1",
   "division A"
  ],
  "category": "Organizaciones",
  "status": "canon",
  "tags": [
   "divisiones",
   "organizacion",
   "a",
   "b",
   "c"
  ],
  "description": "El Clan Peluche tiene divisiones con funciones diferenciadas: la división A es la central y la más importante; la división B se dedica al entrenamiento; y la división C brinda apoyo. Clan Peluche-A-1 es la unidad más fuerte.",
  "relations": [
   {
    "targetId": "clan-peluche",
    "type": "divisiones de"
   }
  ],
  "sources": "Canon establecido por el propietario del proyecto."
 },
 {
  "id": "don-ardilla",
  "name": "Don Ardilla",
  "aliases": [
   "Muerte-Dividida"
  ],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "loco",
   "buenos",
   "maestros"
  ],
  "description": "Don Ardilla tiene 22 años y es el mejor amigo de Mone. Sus técnicas incluyen Santuario, Flamas Divinas y Diez Sombras, además de unas 300 técnicas que usa poco o nada. Es el sexto maestro y enseña control de maldiciones y destrucción.",
  "relations": [
   {
    "targetId": "mone",
    "type": "Mejor amigo de"
   },
   {
    "type": "Ocupacion y clan",
    "targetId": "clan-peluche"
   }
  ],
  "sources": "Clan Peluche"
 },
 {
  "id": "el-infinito",
  "name": "El Infinito",
  "aliases": [
   "Infinito"
  ],
  "category": "Poderes",
  "status": "canon",
  "tags": [
   "poder original",
   "mone"
  ],
  "description": "Uno de los cuatro poderes originales de Mone. Su funcionamiento se inspira en el Infinito de Jujutsu Kaisen. Es un poder separado, conectado por su concepto con Antigravedad, Masa y Control del espacio.",
  "relations": [
   {
    "type": "poder original de",
    "targetId": "mone"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "esponja",
  "name": "Esponja",
  "aliases": [
   "Esponja100%"
  ],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "esponja",
   "marcos"
  ],
  "description": "Esponja es el rey y creador del clan Esponja y amigo de palito,sus poderes están basados en esponjas y es muy fuerte y su grado es grado 1 alto y es amigo y integrante del clan peluche y el personaje fue creado y es de Marcos Álvarez. Y si usará el 100% le ganaría a palito y melena si usarán su 50% ellos pero perdería contra león 100% o palito y melena 100%",
  "relations": [
   {
    "type": "Amigo de",
    "targetId": "clan-peluche"
   },
   {
    "type": "Aliado de",
    "targetId": "mone"
   },
   {
    "type": "Amigo de",
    "targetId": "mone"
   }
  ],
  "sources": "Mone"
 },
 {
  "id": "familia-de-zorry",
  "name": "Familia de Zorry",
  "aliases": [],
  "category": "Familias",
  "status": "canon",
  "tags": [
   "familia"
  ],
  "description": "Familia de Zorry: su hermana Sirris y sus padres Zorris y Zorrus.",
  "relations": [
   {
    "type": "incluye",
    "targetId": "zorry"
   },
   {
    "type": "incluye",
    "targetId": "sirris"
   },
   {
    "targetId": "zorris",
    "type": "incluye"
   },
   {
    "type": "incluye",
    "targetId": "zorrus"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "familia-pusheen",
  "name": "Familia Pusheen",
  "aliases": [
   "Pusheen",
   "Puschenk"
  ],
  "category": "Familias",
  "status": "canon",
  "tags": [
   "colonia"
  ],
  "description": "«Pusheen» es la escritura oficial; «Puschenk» es una variante o errata que se refiere a lo mismo y no debe usarse como nombre oficial. La familia Pusheen funciona como una colonia. Es la familia de Leopardito, que es su rey.",
  "relations": [
   {
    "targetId": "leopardito",
    "type": "gobernada por"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "fundacion-clan-peluche",
  "name": "Fundación del Clan Peluche",
  "aliases": [
   "origen del clan",
   "año de fundación"
  ],
  "category": "Historia",
  "status": "canon",
  "tags": [
   "historia",
   "fundacion",
   "origen"
  ],
  "description": "Clan Peluche fue fundado por Mone en el año 14 d. C., cuando obtuvo sus poderes. Su propósito original fue proteger a otros de monstruos y maldiciones. La organización existe desde hace aproximadamente 2070 años según la actualización temporal indicada por el propietario. También se describe como una organización existente desde la creación del multiverso. Esta descripción y la fundación en el 14 d. C. no se han conciliado: pendiente de aclaración del propietario; no elegir una versión.",
  "relations": [
   {
    "type": "fecha de fundación de",
    "targetId": "clan-peluche"
   }
  ],
  "sources": "Canon establecido por el propietario del proyecto."
 },
 {
  "id": "grado-4",
  "name": "Grado 4",
  "aliases": [],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rango",
   "rangos",
   "grados",
   "barrio",
   "zorry"
  ],
  "description": "Grado 4: nivel asociado a la capacidad de destruir un barrio. Fue el grado anterior de Zorry antes de ascender a Calamidad Alto #2.",
  "relations": [
   {
    "targetId": "zorry",
    "type": "rango anterior de"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "ice-mone",
  "name": "Ice Mone",
  "aliases": [
   "Muerte-Helada"
  ],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "buenos",
   "hielo",
   "pingui"
  ],
  "description": "Ice Mone es el Octavo Maestro y sus tecnicas son, Criokinesis y Manipulacion de Pusheens Divinos y da clases de Defensa contra Maldiciones y  Domacion y siempre cumplira con una promesa o deber. (y es mucho mas fuerte que pingui en el hielo",
  "relations": [
   {
    "type": "oficio y clan",
    "targetId": "clan-peluche"
   }
  ],
  "sources": "Mone"
 },
 {
  "id": "jerarquia-cosmologica",
  "name": "Jerarquía cosmológica",
  "aliases": [],
  "category": "Cosmología",
  "status": "canon",
  "tags": [
   "universos",
   "multiverso",
   "cosmoverso",
   "68,947,000"
  ],
  "description": "La jerarquía confirmada es Universo < Multiverso < Cosmoverso. El número oficial comunicado por el propietario es 68,947,000 universos y sigue creciendo.",
  "relations": [],
  "sources": "Canon previo del proyecto; información complementaria recopilada al 8 de diciembre de 2026."
 },
 {
  "id": "lema-clan-peluche",
  "name": "Lema oficial del Clan Peluche",
  "aliases": [
   "lema",
   "frase del clan",
   "proteger es nuestra labor"
  ],
  "category": "Organizaciones",
  "status": "canon",
  "tags": [
   "lema",
   "identidad",
   "mision",
   "proteccion"
  ],
  "description": "El lema oficial del Clan Peluche es: «Proteger es nuestra Labor, Salvar al Multiverso es la Misión!». Resume su propósito protector y su misión multiversal.",
  "relations": [
   {
    "type": "lema de",
    "targetId": "clan-peluche"
   }
  ],
  "sources": "Canon establecido por el propietario del proyecto."
 },
 {
  "id": "leon",
  "name": "Leon",
  "aliases": [
   "Leon100%"
  ],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "leon"
  ],
  "description": "Esuy fuerte y sus poderes son de garras y cortes de león y su poder más fuerte se llama rugido y puede lanzar cosas volando con su rugido sonico y a su 100% es muy fuerte y le ganaría a melena,palito y esponja y es un personaje de Marcos Álvarez y creado por marcos alvarez",
  "relations": [
   {
    "type": "Rey y jefe del",
    "targetId": "clan-leon"
   },
   {
    "type": "Aliado y amigo del",
    "targetId": "clan-peluche"
   },
   {
    "type": "Amigo de",
    "targetId": "mone"
   }
  ],
  "sources": ""
 },
 {
  "id": "leopardito",
  "name": "Leopardito",
  "aliases": [],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "rey",
   "familia pusheen",
   "tercer maestro",
   "rebotes",
   "transfiguracion",
   "cortes"
  ],
  "description": "Leopardito tiene 14 años, es el rey de la familia/colonia Pusheen y el tercer maestro. Sus técnicas incluyen transfiguración mejorada (comparada por el creador con la de Mahito), cortes mejorados (comparados con Shrine de Sukuna) y rebotes. Con Rebotes, cada rebote acertado al enemigo aumenta exponencialmente la potencia del siguiente golpe. Está entre los tres maestros más poderosos junto con Mone y Zorry.",
  "relations": [
   {
    "targetId": "familia-pusheen",
    "type": "rey de"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "los-ocho-maestros",
  "name": "Los ocho maestros",
  "aliases": [
   "ocho maestros",
   "maestros"
  ],
  "category": "Maestros",
  "status": "canon",
  "tags": [
   "maestros",
   "jerarquia",
   "discípulos",
   "maestro oficial"
  ],
  "description": "Los ocho maestros oficiales son, en este orden: Mone (1.º), Zorry (2.º), Leopardito (3.º), Mone Telaraña (4.º), Mone Chocolate (5.º), Don Ardilla (6.º), Cremita (7.º) e Ice Mone (8.º). Un maestro oficial debe ser muy competente y capaz de empatar contra otros maestros. Un discípulo puede ascender cuando su maestro queda por debajo de él o muere. El primer maestro fue de grado Dios. No se han establecido aquí reglas adicionales de sucesión para todos los casos. Nota: «el primer maestro fue de grado Dios» y «Mone es el 1.er maestro, Calamidad Alto ++» no se han conciliado (puede referirse a otra época); pendiente de aclaración del propietario.",
  "relations": [
   {
    "targetId": "mone",
    "type": "maestro",
    "note": "1.º maestro"
   },
   {
    "targetId": "zorry",
    "type": "maestro",
    "note": "2.º maestro"
   },
   {
    "targetId": "leopardito",
    "type": "maestro",
    "note": "3.º maestro"
   },
   {
    "targetId": "mone-telarana",
    "type": "maestro",
    "note": "4.º maestro"
   },
   {
    "targetId": "mone-chocolate",
    "type": "maestro",
    "note": "5.º maestro"
   },
   {
    "targetId": "don-ardilla",
    "type": "maestro",
    "note": "6.º maestro"
   },
   {
    "targetId": "cremita",
    "type": "maestro",
    "note": "7.º maestro"
   },
   {
    "targetId": "ice-mone",
    "type": "maestro",
    "note": "8.º maestro"
   }
  ],
  "sources": "Los ocho maestros son Mone,Zorry, Leopardito,Mone telaraña,Mone chocolate,Don ardilla,Cremita y Ice Mone"
 },
 {
  "id": "marcos-melena-numero-22",
  "name": "Marcos / Melena — puesto #22",
  "aliases": [],
  "category": "Personajes",
  "status": "canon",
  "tags": [],
  "description": "En el registro de jerarquía mencionado por el propietario, Melena de Marcos aparece en el puesto #22 del Clan Peluche. No se deben deducir otros puestos a partir de este dato.",
  "relations": [],
  "sources": "Canon previo del proyecto; información complementaria recopilada al 8 de diciembre de 2026."
 },
 {
  "id": "masa",
  "name": "Masa",
  "aliases": [],
  "category": "Poderes",
  "status": "canon",
  "tags": [
   "poder original",
   "mone"
  ],
  "description": "Uno de los cuatro poderes originales de Mone. Es un poder separado, conectado por su concepto con Antigravedad, Control del espacio y El Infinito.",
  "relations": [
   {
    "type": "poder original de",
    "targetId": "mone"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "melena",
  "name": "Melena",
  "aliases": [
   "Melena100%"
  ],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "melena",
   "marcos"
  ],
  "description": "Melena es un humano con pelo largo y que crece infinitamente cada día y su pelo es de muchos kilómetros y sus poderes están basados con el pelo y puede controlarlo con libertad y manipular sus propiedades es muy fuerte es de grado especial medio y es amigo de Mone y del Clan peluche y de palito de Esponja y de León y son aliados estos y está creado por Marcos Álvarez y si usaras su 100% podría ganarle a palito León y Esponja",
  "relations": [
   {
    "type": "Amigo y el del",
    "targetId": "clan-peluche"
   }
  ],
  "sources": ""
 },
 {
  "id": "mone",
  "name": "Mone",
  "aliases": [],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "lider",
   "personaje principal",
   "calamidad alto ++",
   "grado",
   "primer maestro",
   "aldea conejo",
   "clan monera",
   "deseo",
   "todos los poderes"
  ],
  "description": "Mone es el líder de Clan Peluche y el personaje más poderoso; el canon establece que nadie puede derrotarlo. Es un Moness de apariencia de conejo, originario de A1, Aldea Conejo y Clan Monera. Está vivo, tiene dinero infinito, su edad habitual es 23 años y su altura habitual 1.90 m, aunque puede detener su crecimiento y adoptar cualquier altura; su color es beige oscuro. Puede modificar cuerpo, identidad, apariencia y tamaño, e incluso convertirse en una taza. Su grado general es Calamidad Alto ++. Estadísticas registradas: velocidad infinita/instantánea; fuerza Calamidad Alto ++; resistencia Calamidad Alto (un borrado existencial le causaría solo un rasguño o menos); reserva de Kunan Calamidad Alto; producción y refinamiento de Kunan Calamidad Alto ++; eficiencia total; IQ 186 (sabe todo y lo disimula); técnicas de combate Calamidad Alto +. Puede crear, borrar y recrear el universo 50 veces en dos días sin mucho esfuerzo. Obtuvo sus poderes por un deseo de ser muy fuerte: su hermano dijo accidentalmente «totalmente fuerte», lo que hizo que el deseo se interpretara de forma mucho más amplia de lo que Mone pretendía. Tiene cuatro poderes originales separados, conectados por sus conceptos (no deben fusionarse en una sola habilidad): Antigravedad, Masa, Control del espacio y El Infinito. Además posee todos los poderes que existen, pueden existir y existirán; tiene otros poderes ocultos que no se han revelado y no deben inventarse. Su dominio es Vacío Infinito y su técnica Sobrecarga Mágica hace que todos sus poderes ataquen simultáneamente. Tiene una cicatriz/quemadura en la espalda de su pelea contra el Rey del Fuego y es el primer maestro. Vive en una mini-mansión sencilla. Suele evitar resolver todos los combates de inmediato: lee a sus oponentes, a veces les permite probarse o les enseña, y rara vez mata, principalmente cuando protege a otros.",
  "relations": [
   {
    "type": "líder de",
    "targetId": "clan-peluche"
   },
   {
    "type": "tiene el poder",
    "targetId": "antigravedad"
   },
   {
    "targetId": "masa",
    "type": "tiene el poder"
   },
   {
    "type": "tiene el poder",
    "targetId": "control-del-espacio"
   },
   {
    "type": "tiene el poder",
    "targetId": "el-infinito"
   },
   {
    "targetId": "vacio-infinito",
    "type": "tiene la expansión de dominio"
   },
   {
    "targetId": "sobrecarga-magica",
    "type": "tiene la habilidad"
   },
   {
    "type": "Es grado",
    "targetId": "calamidad-alto"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "mone-chocolate",
  "name": "Mone Chocolate",
  "aliases": [
   "Mago-curativo"
  ],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "mago",
   "buenos",
   "maestros"
  ],
  "description": "Mone Chocolate tiene 19 años. Es hechicero y fue sanador; posee la tercera mejor curación, por debajo de Zorry y Mone. Puede curarse a sí mismo o a otros y conoce y puede usar todas las técnicas de curación existentes, incluso revivir a alguien, pero revivir consume todo su Kunan y tarda mucho. Es el quinto maestro y enseña Magia Curativa y pociones. Su grado es Dios Alto #1.",
  "relations": [
   {
    "type": "Profecion actual y clan:",
    "targetId": "clan-peluche"
   }
  ],
  "sources": "Clan Peluche"
 },
 {
  "id": "mone-telarana",
  "name": "Mone telaraña",
  "aliases": [
   "El-hechicero-7:3"
  ],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "fuertes",
   "buenos",
   "maestro"
  ],
  "description": "Mone Telaraña tiene 28 años, mide 2.3 metros y pertenece a la especie Mone. Es el cuarto maestro y el cuarto más fuerte del grupo; fue maestro de su propio dojo de lucha. Enseñó a Mone a usar y controlar sus poderes y a hacerse más fuerte; actualmente es maestro de Zorry, Cremita, Tigry, Zebri y Conejita. Porta el bastón Nhyoy, que puede almacenar, mantener, expulsar y manipular cargas eléctricas. Sus técnicas incluyen Ratio/Proporción y Técnica de Rayo.",
  "relations": [
   {
    "type": "Clan y Profesion:",
    "targetId": "clan-peluche"
   },
   {
    "type": "es grado calamidad #4",
    "targetId": "calamidad-alto"
   },
   {
    "type": "pelea mas dificil que el ha ganado contra el",
    "targetId": "rey-de-los-monstruos"
   }
  ],
  "sources": "Clan Peluche"
 },
 {
  "id": "pingui-mundo-pingui",
  "name": "Mundo Pingüi",
  "aliases": [],
  "category": "Universos",
  "status": "canon",
  "tags": [],
  "description": "Pingüi es el rey del Mundo Pingüi. El propietario indicó que no cuenta con reconocimiento de UCR. El Mundo Pingüi tiene como aliados a Popcats y a las melenas. Pingüi está registrado como Grado 2. No se debe atribuirle manipulación de gravedad.",
  "relations": [],
  "sources": "Canon previo del proyecto; información complementaria recopilada al 8 de diciembre de 2026."
 },
 {
  "id": "mone-no-puede-ser-derrotado",
  "name": "Nadie puede derrotar a Mone",
  "aliases": [],
  "category": "Reglas",
  "status": "canon",
  "tags": [],
  "description": "Regla absoluta del canon: nadie le gana a Mone. Mon IA debe respetarla en comparaciones, torneos e hipótesis y no declarar que otro personaje derrota a Mone.",
  "relations": [],
  "sources": "Canon previo del proyecto; información complementaria recopilada al 8 de diciembre de 2026."
 },
 {
  "id": "regla-no-inventar-canon",
  "name": "No inventar información del canon",
  "aliases": [],
  "category": "Reglas",
  "status": "canon",
  "tags": [],
  "description": "El propietario del proyecto es la autoridad absoluta del canon. Mon IA debe distinguir entre datos confirmados, datos pendientes e hipótesis. No debe inventar poderes, nombres, requisitos de rangos, historias o relaciones para llenar vacíos.",
  "relations": [],
  "sources": "Canon previo del proyecto; información complementaria recopilada al 8 de diciembre de 2026."
 },
 {
  "id": "padres-y-familiares",
  "name": "Padres y familiares",
  "aliases": [],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "familias",
   "padres"
  ],
  "description": "Todos los peluches y personajes buenos o del clan peluche tienen padres o familiares",
  "relations": [],
  "sources": ""
 },
 {
  "id": "palito",
  "name": "Palito",
  "aliases": [
   "Palito",
   "palito-transformado"
  ],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "árbol",
   "palito",
   "palo",
   "ramas",
   "grados-fuertes",
   "personajes-de-marcos"
  ],
  "description": "Palito es un palo de paleta con vida del universo del Clan peluche es grado especial alto y sus poderes tienen el concepto de naturaleza y palos algunos poderes que tiene son crear palos tiene también poderes de enredaderas de palos puede crear palitos más palitos y tiene y vive en su propio universo llamado universo palito y su tiene un plan es líder del plan palito y es amigo de Money son muy buenos amigos y el personaje es de Marcos Álvarez.creditos a el por el personaje. y lo creo Marcos Alvarez",
  "relations": [
   {
    "type": "Rey del",
    "targetId": "clan-palito"
   },
   {
    "type": "Amigo de",
    "targetId": "mone"
   },
   {
    "targetId": "clan-peluche",
    "type": "Integrante del"
   },
   {
    "targetId": "clan-palito",
    "type": "Integrante del"
   }
  ],
  "sources": "Clan peluche oficial"
 },
 {
  "id": "peluches-y-juguetes",
  "name": "Peluches y juguetes",
  "aliases": [
   "peluches",
   "juguetes"
  ],
  "category": "Especies",
  "status": "canon",
  "tags": [
   "tamaño",
   "especie"
  ],
  "description": "En promedio, los peluches y juguetes tienen el doble de altura y el doble de peso que los humanos adultos.",
  "relations": [],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "pingui",
  "name": "Pingüi",
  "aliases": [
   "dictador",
   "pingui"
  ],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "malos-de-la-temorada-3",
   "malo",
   "hielo",
   "grados2"
  ],
  "description": "Pingüi es el rey y jefe(dictador) del clan Pingüi, los Pingüis tienen una tienda de poderes y Pingüi tiene estos poderes y algunos mas:agujero negro artifical(debil),que hace dañño y atrae,Hielo:puede crear hielo pero sin tanta maestria,garrapata:te atrapa con las alas y te hace daño de veneno,bloqueo:te da un golpe en un hombro rapidamente,estiramiento pingui:se puede estirar sus alas pero no tanto y es grado 2",
  "relations": [
   {
    "type": "rey y dictador del",
    "targetId": "clan-pingui"
   }
  ],
  "sources": "Mone"
 },
 {
  "id": "restriccion-pingui-gravedad",
  "name": "Pingüi no manipula la gravedad",
  "aliases": [],
  "category": "Reglas",
  "status": "canon",
  "tags": [],
  "description": "Pingüi no puede manipular la gravedad. Mon IA no debe atribuirle ese poder.",
  "relations": [],
  "sources": "Canon previo del proyecto; información complementaria recopilada al 8 de diciembre de 2026."
 },
 {
  "id": "poblacion-clan-peluche",
  "name": "Población del Clan Peluche",
  "aliases": [
   "miembros del clan",
   "cantidad de integrantes"
  ],
  "category": "Organizaciones",
  "status": "canon",
  "tags": [
   "poblacion",
   "miembros",
   "estadisticas"
  ],
  "description": "El Clan Peluche cuenta con exactamente 11.57 millones de miembros.",
  "relations": [
   {
    "type": "población de",
    "targetId": "clan-peluche"
   }
  ],
  "sources": "Canon establecido por el propietario del proyecto."
 },
 {
  "id": "regla-mone-invencible",
  "name": "Regla canónica: nadie derrota a Mone",
  "aliases": [
   "Nadie le gana a Mone",
   "Mone invencible"
  ],
  "category": "Reglas",
  "status": "canon",
  "tags": [
   "mone",
   "regla",
   "poder",
   "canon"
  ],
  "description": "En el canon de Clan Peluche, nadie puede derrotar a Mone. Mon IA debe respetar esta regla y no proponer personajes que le ganen. Mone es el personaje más poderoso y el líder actual del Clan Peluche.",
  "relations": [
   {
    "type": "regla sobre",
    "targetId": "mone"
   }
  ],
  "sources": "Regla explícita confirmada por el propietario del proyecto."
 },
 {
  "id": "regla-votacion-universos",
  "name": "Regla de votación para prohibir universos",
  "aliases": [
   "prohibicion de universos",
   "voto para expulsar universos"
  ],
  "category": "Reglas",
  "status": "canon",
  "tags": [
   "reglas",
   "votaciones",
   "universos"
  ],
  "description": "No se puede prohibir ni vetar un universo del Clan Peluche sin realizar una votación.",
  "relations": [
   {
    "targetId": "clan-peluche",
    "type": "regla de"
   }
  ],
  "sources": "Canon establecido por el propietario del proyecto."
 },
 {
  "id": "kunan-grado-calamidad",
  "name": "Requisito del rango Calamidad",
  "aliases": [
   "Calamidad",
   "grado calamidad"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "calamidad",
   "multiversal",
   "promociones"
  ],
  "description": "El rango Calamidad corresponde al nivel multiversal: requiere poder para destruir un multiverso. Las promociones también deben cumplir los requisitos establecidos de destrucción y promedio de grado. No se debe conceder este rango únicamente por fama, título o posición política.",
  "relations": [
   {
    "type": "criterio de",
    "targetId": "rangos-kunan"
   }
  ],
  "sources": "Canon establecido por el propietario del proyecto."
 },
 {
  "id": "rey-de-los-monstruos",
  "name": "Rey de los Monstruos",
  "aliases": [],
  "category": "Monstruos",
  "status": "canon",
  "tags": [
   "monstruos",
   "rey"
  ],
  "description": "No tiene un nombre propio conocido: se le llama Rey de los Monstruos. Gobierna de manera independiente. No puede controlar a los demás monstruos. No es el monstruo más poderoso por el simple hecho de ser rey. Su nombre, poderes e historia no se conocen: no se deben inventar.",
  "relations": [],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "sirris",
  "name": "Sirris",
  "aliases": [],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "familia de zorry"
  ],
  "description": "Sirris es la hermana de Zorry.",
  "relations": [
   {
    "type": "hermana de",
    "targetId": "zorry"
   },
   {
    "type": "miembro de",
    "targetId": "familia-de-zorry"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "melena-y-clan-pingui",
  "name": "Situación de Melena en el Clan Pingüi",
  "aliases": [],
  "category": "Historia",
  "status": "canon",
  "tags": [],
  "description": "Según el canon indicado por el propietario, Melena es esclava del Clan Pingüi. En la hipótesis de que Melena fuera débil, el Clan Pingüi la mataría por no ser especial. Esta información debe tratarse como parte del mundo ficticio y no extrapolarse a otros personajes.",
  "relations": [],
  "sources": "Canon previo del proyecto; información complementaria recopilada al 8 de diciembre de 2026."
 },
 {
  "id": "sobrecarga-magica",
  "name": "Sobrecarga Mágica",
  "aliases": [
   "Sobrecarga Magica"
  ],
  "category": "Habilidades",
  "status": "canon",
  "tags": [
   "mone"
  ],
  "description": "Habilidad de Mone: todos sus poderes atacan simultáneamente al oponente.",
  "relations": [
   {
    "type": "habilidad de",
    "targetId": "mone"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "universo-a1",
  "name": "Universo A1",
  "aliases": [
   "A1"
  ],
  "category": "Universos",
  "status": "canon",
  "tags": [
   "universo",
   "origen de mone",
   "pendiente de aclaracion"
  ],
  "description": "La referencia «A1» aparece asociada al origen de Mone (Aldea Conejo, Clan Monera). El universo principal seguro está registrado también como «1A». No se debe asumir que A1 y 1A son nombres idénticos hasta que el propietario confirme el orden exacto.",
  "relations": [
   {
    "type": "forma parte de",
    "targetId": "cosmologia"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "universo-marcos",
  "name": "Universo Marcos",
  "aliases": [
   "universo de Marcos"
  ],
  "category": "Universos",
  "status": "canon",
  "tags": [
   "universo",
   "marcos",
   "alianzas"
  ],
  "description": "El Universo Marcos fue creado por Marcos, creador de Melena y Palito. Contiene varios clanes, entre ellos el Clan Melena, el Clan Palito y el Clan Pica Pica. Marcos y sus universos son aliados del Clan Peluche.",
  "relations": [
   {
    "targetId": "clan-peluche",
    "type": "aliado de"
   },
   {
    "type": "contiene",
    "targetId": "clan-melena"
   },
   {
    "type": "contiene",
    "targetId": "clan-palito"
   }
  ],
  "sources": "Información de contexto del proyecto Clan Peluche, establecida por el propietario."
 },
 {
  "id": "vacio-infinito",
  "name": "Vacío Infinito",
  "aliases": [
   "Vacio Infinito"
  ],
  "category": "Habilidades",
  "status": "canon",
  "tags": [
   "expansion de dominio"
  ],
  "description": "Expansión de Dominio de Mone. Zorry también la tiene.",
  "relations": [
   {
    "type": "expansión de dominio de",
    "targetId": "mone"
   },
   {
    "type": "expansión de dominio de",
    "targetId": "zorry"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "regla-no-prohibir-universos-sin-voto",
  "name": "Votación para prohibir universos",
  "aliases": [],
  "category": "Reglas",
  "status": "canon",
  "tags": [],
  "description": "No se puede prohibir ni vetar un universo sin realizar una votación.",
  "relations": [],
  "sources": "Canon previo del proyecto; información complementaria recopilada al 8 de diciembre de 2026."
 },
 {
  "id": "zorris",
  "name": "Zorris",
  "aliases": [],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "familia de zorry"
  ],
  "description": "Zorris es uno de los padres de Zorry (y de Sirris).",
  "relations": [
   {
    "type": "padre o madre de",
    "targetId": "zorry"
   },
   {
    "type": "miembro de",
    "targetId": "familia-de-zorry"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "zorrus",
  "name": "Zorrus",
  "aliases": [],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "familia de zorry"
  ],
  "description": "Zorrus es uno de los padres de Zorry (y de Sirris).",
  "relations": [
   {
    "targetId": "zorry",
    "type": "padre o madre de"
   },
   {
    "type": "miembro de",
    "targetId": "familia-de-zorry"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "zorry",
  "name": "Zorry",
  "aliases": [],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "personaje principal",
   "calamidad alto",
   "puesto 2",
   "segundo maestro",
   "expansion de dominio"
  ],
  "description": "Zorry es uno de los personajes principales y protagonista; es un zorro de 15 años. Su rango anterior era Grado 4 y ascendió a Calamidad Alto #2. Tiene todos los poderes de Mone, aunque menos dominados, y también la Expansión de Dominio Vacío Infinito: es como Mone, pero más débil. Obtuvo sus poderes mediante entrenamiento, gracias a Mone y mediante una máquina expendedora. Actualmente es el segundo maestro. Su objetivo incluye salvar el pueblo zorro y detener a Mone Oscuro para proteger los universos. No se deben inventar poderes específicos adicionales ni atribuirle Sobrecarga Mágica sin confirmación.",
  "relations": [
   {
    "type": "tiene los poderes de",
    "targetId": "mone"
   },
   {
    "type": "tiene la expansión de dominio",
    "targetId": "vacio-infinito"
   },
   {
    "type": "rango anterior",
    "targetId": "grado-4"
   },
   {
    "type": "rango actual (#2)",
    "targetId": "calamidad-alto"
   },
   {
    "type": "hermano de",
    "targetId": "sirris"
   },
   {
    "type": "hijo de",
    "targetId": "zorris"
   },
   {
    "targetId": "zorrus",
    "type": "hijo de"
   },
   {
    "type": "miembro de",
    "targetId": "familia-de-zorry"
   }
  ],
  "sources": "Canon inicial confirmado por el propietario (diciembre de 2026)."
 },
 {
  "id": "rangos-kunan",
  "name": "Sistema de rangos Kunan",
  "aliases": [
   "rangos",
   "sistema de rangos",
   "rangos del Clan Peluche",
   "15 rangos",
   "escala de grados",
   "grados Kunan",
   "rangos y grados"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "kunan",
   "clasificación",
   "grados",
   "clasificacion",
   "calamidad",
   "dios",
   "galaxia",
   "demonio",
   "supremo",
   "especial",
   "semi grado 1",
   "semi grado 2",
   "grado 1",
   "grado 2",
   "grado 3",
   "grado 4",
   "grado 5",
   "grado 6",
   "grado 7",
   "trabajador"
  ],
  "description": "El sistema oficial tiene 15 rangos, ordenados de mayor a menor por capacidad destructiva: Calamidad (multiversos); Dios (un universo); Galaxia (galaxias); Demonio (un sistema solar); Supremo (un planeta); Especial (medio planeta); Grado 1 (un continente); Semi Grado 1 (un país); Grado 2 (una ciudad); Semi Grado 2 (un pueblo); Grado 3 (una aldea); Grado 4 (un barrio); Grado 5 (una estructura); Grado 6 (un grupo humano); Grado 7 (un humano). Cada rango puede expresarse con rendimiento bajo, medio o alto, y también con el modificador «++» cuando corresponda. Calamidad exige poder destruir un multiverso; no se concede por fama, título o posición política. Las promociones deben cumplir los requisitos de destrucción y el promedio de grado correspondiente. El sistema también evalúa fuerza, velocidad, resistencia, reserva, producción, refinamiento y eficiencia de Kunan, IQ, técnicas y capacidad de combate. No se ha especificado aquí una fórmula matemática única para calcular el promedio ni todos los umbrales internos de cada subnivel. Además existe el rango Trabajador, reservado exclusivamente para trabajadores; no se ha establecido su equivalencia destructiva con los 15 grados de combate.",
  "relations": [],
  "sources": "Síntesis conservadora de entradas de rangos ya confirmadas; el orden completo sigue pendiente."
 },
 {
  "id": "kunan",
  "name": "Kunan",
  "aliases": [
   "energía del alma",
   "sistema Kunan"
  ],
  "category": "Poderes",
  "status": "canon",
  "tags": [
   "kunan",
   "energía",
   "poder",
   "colores",
   "energia del alma",
   "estadisticas",
   "sistema de poder",
   "tecnicas",
   "dominios"
  ],
  "description": "El Kunan es la energía del alma y el sistema de poder central de Clan Peluche. Colores conocidos: azul (normal), rojo (ira o maldad), amarillo/naranja (instinto), morado (maldiciones o energía artificial), verde (probabilidad o suerte) y celeste (control refinado). El Kunan tiene prioridad sobre otros sistemas de poder e ignora sus reglas, salvo restricciones divinas. Los seres sin Kunan no pueden dañar a usuarios de Kunan, excepto cuando se aplica una restricción divina. El Kunan se utiliza para técnicas, defensas, curación, barreras y dominios. Las estadísticas evaluadas incluyen fuerza, velocidad, resistencia, reserva, producción, refinamiento y eficiencia de Kunan, IQ, técnicas y combate.",
  "relations": [],
  "sources": "Canon confirmado por el propietario del proyecto."
 },
 {
  "id": "esferas-de-poder",
  "name": "Esferas de Poder",
  "aliases": [
   "esfera de poder",
   "esferas",
   "orbes de poder"
  ],
  "category": "Artefactos",
  "status": "canon",
  "tags": [
   "kunan",
   "poderes",
   "coleccionables",
   "tecnicas"
  ],
  "description": "Las Esferas de Poder aparecen aleatoriamente a partir del Kunan. Brillan y llevan grabado un símbolo que indica la técnica o poder que contienen. Cada esfera contiene un solo poder. Al romperse, se adhiere a quien la recoge y le permite obtener o aprender ese poder. Una persona puede aprender una técnica sin poder ejecutarla si no posee ese poder o no nació con la capacidad correspondiente. Las esferas pueden recolectarse, acumularse, venderse e intercambiarse; cualquier persona puede reunirlas. No son peligrosas por sí mismas. Si nadie las recoge, desaparecen aproximadamente después de 4–5 días. No fusionan personalidades, cuerpos ni poderes.",
  "relations": [
   {
    "targetId": "kunan",
    "type": "aparecen a partir de"
   }
  ],
  "sources": "Canon confirmado por el propietario del proyecto; recopilación de decisiones previas al 8 de diciembre de 2026."
 },
 {
  "id": "replica-fisica-esfera-poder",
  "name": "Réplica física de una Esfera de Poder",
  "aliases": [
   "esfera física",
   "réplica de esfera",
   "esfera de 25 mm"
  ],
  "category": "Artefactos",
  "status": "canon",
  "tags": [
   "prototipo",
   "fabricación",
   "translúcida",
   "colección"
  ],
  "description": "Diseño físico que el propietario está preparando para fabricar. Tamaño objetivo: aproximadamente 25 mm de diámetro. Apariencia: translúcida, similar a los Orbeez. Estructura: semihueca/hueca para poder guardar cualquier objeto pequeño. Cierre: a presión, sin herramientas. El contenido no tiene que ser una grabación: también se puede colocar un objeto pequeño o un dibujo. La primera tanda prevista es de aproximadamente 100 unidades para reserva. Estos son requisitos del objeto físico de colección y no cambian por sí solos las reglas sobrenaturales de las esferas dentro del universo.",
  "relations": [
   {
    "targetId": "esferas-de-poder",
    "type": "réplica física de"
   }
  ],
  "sources": "Decisiones de diseño expresadas directamente por el propietario en la conversación del 8 de diciembre de 2026."
 },
 {
  "id": "maquinas-expendedoras-esferas",
  "name": "Máquinas expendedoras de Esferas de Poder",
  "aliases": [
   "máquina expendedora",
   "maquinas de esferas",
   "expendedora de poderes"
  ],
  "category": "Artefactos",
  "status": "canon",
  "tags": [
   "maquinas",
   "kunan",
   "esferas",
   "Mone",
   "recolección"
  ],
  "description": "Máquinas inventadas por Mone relacionadas con las Esferas de Poder. Pueden medir Kunan, refinamiento, técnicas y potencial futuro, pero sus mediciones tienen poca exactitud y en ocasiones realizan encuestas. El personal controla las máquinas, coloca o repone las esferas y una IA las ordena. Las esferas raras cuestan más. Los recolectores cobran 1 millón de mons por esfera; cualquier persona puede acumular esferas.",
  "relations": [
   {
    "targetId": "esferas-de-poder",
    "type": "dispensan y gestionan"
   },
   {
    "targetId": "kunan",
    "type": "miden"
   }
  ],
  "sources": "Canon y funcionamiento confirmados por el propietario del proyecto."
 },
 {
  "id": "prototipo-maquina-expendedora-arduino",
  "name": "Prototipo físico de máquina expendedora (Arduino)",
  "aliases": [
   "máquina Arduino",
   "maquina expendedora Arduino",
   "maqueta expendedora"
  ],
  "category": "Artefactos",
  "status": "canon",
  "tags": [
   "arduino",
   "prototipo",
   "maqueta",
   "electrónica"
  ],
  "description": "Proyecto de maqueta física de una máquina expendedora de Esferas de Poder para una maqueta mediana o pequeña de Clan Peluche. Controlador previsto: Arduino Uno. Tamaño aproximado: similar al de un peluche como Mone. Diseño previsto: botones físicos y pantalla a color; para una primera versión se contempla empezar con un display de 7 segmentos. Debe permitir seleccionar una esfera específica o recibir una aleatoria. Las hileras deben poder reabastecerse. Capacidad objetivo: al menos 3–4 hileras, con aproximadamente 3–5 esferas por hilera según el espacio disponible. Son requisitos de diseño del prototipo, no especificaciones de todas las máquinas del universo.",
  "relations": [
   {
    "targetId": "maquinas-expendedoras-esferas",
    "type": "prototipo físico de"
   },
   {
    "targetId": "esferas-de-poder",
    "type": "dispensa"
   }
  ],
  "sources": "Requisitos de construcción confirmados por el propietario en conversaciones del 8 de diciembre de 2026."
 },
 {
  "id": "recolectores-esferas-poder",
  "name": "Recolectores de Esferas de Poder",
  "aliases": [
   "recolector de esferas",
   "recolectores"
  ],
  "category": "Organizaciones",
  "status": "canon",
  "tags": [
   "esferas",
   "recolección",
   "mons"
  ],
  "description": "Los recolectores se encargan de reunir Esferas de Poder. Cobran 1 millón de mons por esfera. Cualquier persona puede acumular esferas; también pueden venderse e intercambiarse. No se ha confirmado una jerarquía, licencia ni organización formal de recolectores.",
  "relations": [
   {
    "targetId": "esferas-de-poder",
    "type": "recolectan"
   }
  ],
  "sources": "Canon confirmado por el propietario del proyecto."
 },
 {
  "id": "rango-calamidad",
  "name": "Calamidad",
  "aliases": [
   "rango calamidad"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "grados",
   "multiversal"
  ],
  "description": "Capacidad de destruir un multiverso. Es la categoría multiversal.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "rango-dios",
  "name": "Dios",
  "aliases": [
   "rango dios"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "grados",
   "universo"
  ],
  "description": "Capacidad de destruir un universo.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "rango-galaxia",
  "name": "Galaxia",
  "aliases": [
   "rango galaxia"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "grados",
   "galaxias"
  ],
  "description": "Capacidad de destruir galaxias. Este rango está debajo de Dios y encima de Demonio.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "rango-demonio",
  "name": "Demonio",
  "aliases": [
   "rango demonio"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "grados",
   "sistema solar"
  ],
  "description": "Capacidad de destruir un sistema solar.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "rango-supremo",
  "name": "Supremo",
  "aliases": [
   "rango supremo"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "grados",
   "planeta"
  ],
  "description": "Capacidad de destruir un planeta.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "rango-especial",
  "name": "Especial",
  "aliases": [
   "rango especial"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "grados",
   "medio planeta"
  ],
  "description": "Capacidad de destruir medio planeta.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "rango-grado-1",
  "name": "Grado 1",
  "aliases": [
   "rango grado 1"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "grados",
   "continente"
  ],
  "description": "Capacidad de destruir un continente.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "rango-semi-grado-1",
  "name": "Semi Grado 1",
  "aliases": [
   "rango semi grado 1"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "grados",
   "país"
  ],
  "description": "Capacidad de destruir un país.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "rango-grado-2",
  "name": "Grado 2",
  "aliases": [
   "rango grado 2"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "grados",
   "ciudad"
  ],
  "description": "Capacidad de destruir una ciudad.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "rango-semi-grado-2",
  "name": "Semi Grado 2",
  "aliases": [
   "rango semi grado 2"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "grados",
   "pueblo"
  ],
  "description": "Capacidad de destruir un pueblo.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "rango-grado-3",
  "name": "Grado 3",
  "aliases": [
   "rango grado 3"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "grados",
   "aldea"
  ],
  "description": "Capacidad de destruir una aldea.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "rango-grado-5",
  "name": "Grado 5",
  "aliases": [
   "rango grado 5"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "grados",
   "estructura"
  ],
  "description": "Capacidad de destruir una estructura.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "rango-grado-6",
  "name": "Grado 6",
  "aliases": [
   "rango grado 6"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "grados",
   "grupo humano"
  ],
  "description": "Capacidad de afectar/destruir un grupo humano.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "rango-grado-7",
  "name": "Grado 7",
  "aliases": [
   "rango grado 7"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "grados",
   "humano"
  ],
  "description": "Capacidad correspondiente a un humano.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "subniveles-rangos",
  "name": "Subniveles y modificadores de rango",
  "aliases": [
   "bajo medio alto",
   "rangos ++",
   "grado alto ++"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "grados",
   "bajo",
   "medio",
   "alto",
   "++"
  ],
  "description": "Los rangos pueden expresarse con rendimiento bajo, medio o alto. También se utiliza el modificador «++» para señalar una condición superior dentro de la clasificación. Estos modificadores no sustituyen los 15 rangos principales. No se ha confirmado una tabla numérica universal que convierta bajo/medio/alto/++ en porcentajes.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "estadisticas-evaluacion-kunan",
  "name": "Estadísticas y evaluación de Kunan",
  "aliases": [
   "estadisticas",
   "promedio de grado",
   "evaluacion de poder"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "estadisticas",
   "fuerza",
   "velocidad",
   "resistencia",
   "reserva",
   "produccion",
   "refinamiento",
   "eficiencia",
   "iq",
   "combate"
  ],
  "description": "Para evaluar a un usuario se consideran fuerza, velocidad, resistencia, reserva de Kunan, producción de Kunan, refinamiento de Kunan, eficiencia de Kunan, IQ, técnicas y capacidad de combate. Las promociones requieren cumplir el nivel de destrucción y el promedio de grado correspondiente. No se ha confirmado una fórmula matemática completa para calcular el promedio.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "expansion-de-dominio",
  "name": "Expansión de Dominio",
  "aliases": [
   "dominios",
   "expansion",
   "domain expansion"
  ],
  "category": "Habilidades",
  "status": "canon",
  "tags": [
   "dominio",
   "dominios",
   "ofensivo",
   "tactico",
   "choque",
   "kunan"
  ],
  "description": "La Expansión de Dominio es una de las técnicas más avanzadas del sistema Kunan. El usuario expande un dominio configurable y aumenta sus estadísticas. Hay dominios de tipo ofensivo y táctico, además de configuraciones/presets. Un dominio puede enfrentarse directamente con otro mediante un choque de dominios. No existe una regla universal que determine todos los efectos de cada dominio: sus propiedades dependen del dominio concreto. No se ha confirmado que todos los dominios tengan exactamente el mismo efecto ni que toda expansión garantice un impacto.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "tipos-de-dominio",
  "name": "Tipos de Dominio y bonificaciones",
  "aliases": [
   "dominio ofensivo",
   "dominio tactico",
   "bonificacion de dominio"
  ],
  "category": "Habilidades",
  "status": "canon",
  "tags": [
   "dominio",
   "dominios",
   "ofensivo",
   "tactico",
   "120%",
   "180%",
   "porcentaje"
  ],
  "description": "Se han confirmado dos tipos/presets principales: el dominio ofensivo proporciona +120% y el dominio táctico proporciona +180%. Las expansiones aumentan las estadísticas. No se ha detallado si esos porcentajes se aplican por igual a cada estadística, cómo se acumulan con otras mejoras ni cuál es la fórmula exacta; Mon IA no debe inventar esos cálculos.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "choque-de-dominios",
  "name": "Choque de Dominios",
  "aliases": [
   "clash de dominios",
   "domain clash",
   "choque de expansion"
  ],
  "category": "Habilidades",
  "status": "canon",
  "tags": [
   "dominio",
   "dominios",
   "choque",
   "clash"
  ],
  "description": "Dos Expansiones de Dominio pueden chocar directamente. El enfrentamiento funciona de manera semejante al concepto de Domain Clash de Jujutsu Kaisen. No se han especificado todas las condiciones de victoria, duración, prioridad o desempate; no deben inventarse.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "dominio-simple",
  "name": "Dominio Simple",
  "aliases": [
   "simple domain"
  ],
  "category": "Habilidades",
  "status": "canon",
  "tags": [
   "tecnicas v",
   "tecnica v",
   "dominio",
   "barrera",
   "golpe asegurado"
  ],
  "description": "Técnica V. Consiste en una barrera que concentra Kunan bajo o alrededor de los pies del usuario. Quienes entran en esa zona quedan expuestos a un golpe asegurado. No se han detallado aquí todas las variantes ni limitaciones.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "velos",
  "name": "Velos",
  "aliases": [
   "velo",
   "barrera de velo"
  ],
  "category": "Habilidades",
  "status": "canon",
  "tags": [
   "tecnicas v",
   "tecnica v",
   "barrera",
   "domo"
  ],
  "description": "Técnica V de barrera. Un Velo es una barrera configurable con forma de domo. Cada configuración nueva añade un segundo al tiempo necesario para crearla. No se han especificado otras limitaciones universales.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "tecnicas-v",
  "name": "Técnicas V",
  "aliases": [
   "tecnica v",
   "tecnicas especiales v"
  ],
  "category": "Habilidades",
  "status": "canon",
  "tags": [
   "kunan",
   "dominio simple",
   "tki",
   "velos",
   "habilidades"
  ],
  "description": "Las Técnicas V son técnicas avanzadas de Kunan y todos pueden utilizarlas. Entre las técnicas V confirmadas están Dominio Simple, TKI (Técnica de Kunan Inverso) y Velos. Algunas son simples y otras avanzadas. No se debe asumir que todas tienen las mismas funciones o requisitos.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "black-flash",
  "name": "Black Flash",
  "aliases": [
   "destello negro",
   "flash negro"
  ],
  "category": "Habilidades",
  "status": "canon",
  "tags": [
   "kunan",
   "impacto",
   "cadena",
   "golpe",
   "0.000000001",
   "10²",
   "10³"
  ],
  "description": "Black Flash es un fenómeno del Kunan que ocurre cuando el impacto se sincroniza con una precisión temporal de 0.000000001 segundos. Puede encadenarse: la progresión de daño indicada por el propietario es 10, 10², 10³ y así sucesivamente. También aumenta las estadísticas, con un efecto descrito como el de Jujutsu Kaisen pero el doble. No se han confirmado límites máximos, probabilidad exacta de activación ni una fórmula adicional; no inventarlos.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "tki",
  "name": "TKI — Técnica de Kunan Inverso",
  "aliases": [
   "tecnica de kunan inverso",
   "kunan inverso"
  ],
  "category": "Habilidades",
  "status": "canon",
  "tags": [
   "tecnicas v",
   "tecnica v",
   "curacion",
   "regeneracion",
   "invertir tecnicas",
   "maldiciones"
  ],
  "description": "TKI significa exactamente Técnica de Kunan Inverso. Es una Técnica V avanzada y curativa: el usuario multiplica/procesa Kunan para crear Kunan inverso, que permite regenerar el cuerpo, curar a sí mismo o a otros e invertir técnicas. Es especialmente letal contra maldiciones. No confundir su nombre con Tekkai, Tekai o Tekkai: la abreviatura oficial es TKI.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "maldiciones",
  "name": "Maldiciones",
  "aliases": [
   "maldicion",
   "espiritus malditos"
  ],
  "category": "Monstruos",
  "status": "canon",
  "tags": [
   "kunan",
   "emociones negativas",
   "residuos",
   "regeneracion",
   "tki",
   "armas de kunan"
  ],
  "description": "Las maldiciones nacen de emociones negativas o de residuos de Kunan que no han sido purificados. Su fuerza depende de la acumulación y de las condiciones que las originan. Poseen Kunan y pueden regenerarse pasivamente; no utilizan TKI para curarse. Para eliminarlas se requiere Kunan, técnicas o poderes de Kunan, armas de Kunan o TKI. El Kunan inverso es especialmente letal contra ellas.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "monstruos",
  "name": "Monstruos",
  "aliases": [
   "monstruo"
  ],
  "category": "Monstruos",
  "status": "canon",
  "tags": [
   "kunan",
   "nucleo",
   "regeneracion",
   "grados",
   "universo"
  ],
  "description": "Los monstruos poseen Kunan y se clasifican mediante grados/rangos. Pueden regenerarse pasivamente y no utilizan TKI para curarse. Un monstruo puede morir si se destruye el universo correspondiente o si se destruye su núcleo; al morir se convierte en polvo. No confundir las reglas de eliminación de monstruos con las de las maldiciones, que tienen sus propias condiciones.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "combate-reglas-generales",
  "name": "Reglas generales de combate",
  "aliases": [
   "reglas de combate",
   "combate",
   "pelea"
  ],
  "category": "Reglas",
  "status": "canon",
  "tags": [
   "combate",
   "no escapar",
   "rendicion",
   "muerte",
   "ataques mortales",
   "equipos"
  ],
  "description": "La regla de combate indicada por el propietario es que nunca se debe escapar de un combate; escapar puede terminar en arresto por cobardía. Se permiten ataques mortales. Se puede combatir individualmente, por equipos o en grupos. No hay reglas especiales de combate solo por ser maestro. La victoria puede obtenerse derrotando al rival, por rendición o por muerte.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "reglas-torneos",
  "name": "Reglas de torneos y árbitros",
  "aliases": [
   "reglas de torneo",
   "arbitros",
   "empates",
   "penalizaciones"
  ],
  "category": "Reglas",
  "status": "canon",
  "tags": [
   "torneo",
   "combate",
   "arbitros",
   "rendimiento",
   "curacion",
   "veto",
   "penalizacion"
  ],
  "description": "En los torneos, árbitros oficiales anónimos pueden intervenir. Abandonar un torneo implica veto o penalización, salvo que exista una emergencia. Si hay empate, se realiza otra ronda; si el empate continúa, gana quien haya tenido mejor rendimiento. Se permite curarse a uno mismo o a un participante durante el combate. Si un espectador cura a un luchador, tanto el luchador como el espectador reciben una penalización. Se permiten combates individuales, por equipos y grupales, así como ataques mortales.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "transferencia-de-poderes",
  "name": "Transferencia de poderes",
  "aliases": [
   "poderes transferidos",
   "transferir poder",
   "poder heredado"
  ],
  "category": "Poderes",
  "status": "canon",
  "tags": [
   "poderes",
   "transferencia",
   "85%",
   "15%",
   "14%",
   "13%",
   "1%",
   "capacidad"
  ],
  "description": "Los poderes pueden compartirse o transferirse. Un poder original tiene el 100% de su capacidad; en la primera transferencia conserva el 85% y pierde un 15%. En transferencias posteriores, el porcentaje perdido disminuye progresivamente: 14% en la segunda, 13% en la tercera y así sucesivamente hasta 1% en la decimoquinta. El porcentaje perdido desaparece definitivamente. Se indicó que el poder puede volver al dueño original si muere quien lo recibió, pero la relación exacta entre esa recuperación y la pérdida permanente de capacidad no está completamente aclarada; tratar ese punto como pendiente y no afirmar que se restaura el 100%.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "requisitos-maestro",
  "name": "Requisitos y sucesión de maestros",
  "aliases": [
   "requisitos de maestro",
   "ascender a maestro",
   "discipulo"
  ],
  "category": "Maestros",
  "status": "canon",
  "tags": [
   "maestros",
   "discípulos",
   "grado dios",
   "jerarquia",
   "ascenso"
  ],
  "description": "Un maestro oficial debe ser muy competente y tener capacidad para empatar contra otros maestros. Un discípulo puede ascender cuando su maestro queda por debajo de él o muere. El primer maestro fue de grado Dios. No se han establecido todas las reglas de nombramiento, sucesión y sustitución para cada caso.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "requisitos-lider-clan-peluche",
  "name": "Requisitos para ser líder de Clan Peluche",
  "aliases": [
   "requisitos del lider",
   "lider de clan peluche"
  ],
  "category": "Organizaciones",
  "status": "canon",
  "tags": [
   "liderazgo",
   "mone",
   "calamidad",
   "iq",
   "sublider"
  ],
  "description": "Para ser líder de Clan Peluche se requiere fuerza suficiente para derrotar al menos a un ser de grado Calamidad, un IQ suficiente y capacidad para empatar contra Mone o resistir frente a él al menos una hora. La sucesión se organiza mediante sublíderes previamente definidos; normalmente el líder actual determina la sucesión o al heredero. Estos criterios fueron incorporados después de la era de Mone; no deben aplicarse retroactivamente a su fundación.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "regla-no-escapar-combate",
  "name": "Prohibición de escapar de un combate",
  "aliases": [
   "no escapar",
   "escapar de combate"
  ],
  "category": "Reglas",
  "status": "canon",
  "tags": [
   "combate",
   "cobardia",
   "arresto",
   "reglas"
  ],
  "description": "Regla confirmada: nunca se debe escapar de un combate. Escapar puede terminar en arresto por cobardía. Esta regla general no elimina la excepción específica de emergencia para abandonar un torneo, donde se aplica la regla de torneos.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "clanes-principales",
  "name": "Los cuatro clanes principales",
  "aliases": [
   "cuatro clanes",
   "clanes principales"
  ],
  "category": "Clanes",
  "status": "canon",
  "tags": [
   "clanes",
   "mone",
   "zorro",
   "pusheen",
   "tigre",
   "lideres"
  ],
  "description": "Los cuatro grandes clanes principales vinculados al Clan Peluche son Clan Mone, Clan Zorro, Clan Pusheen y Clan Tigre. Sus líderes son Mone, Zorry, Leopardito y Zebri, respectivamente. Tigri es el segundo al mando del Clan Tigre. La relación entre estos clanes se debe principalmente a que son los cuatro clanes grandes.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "divisiones-clan-peluche-detalle",
  "name": "Divisiones y códigos del Clan Peluche",
  "aliases": [
   "codigos A B C",
   "divisiones A B C",
   "Clan Peluche-A-1"
  ],
  "category": "Organizaciones",
  "status": "canon",
  "tags": [
   "divisiones",
   "codigos",
   "A",
   "B",
   "C",
   "unidad"
  ],
  "description": "El Clan Peluche utiliza divisiones/códigos A, B y C. En la información registrada, A se relaciona con combate/unidades principales, B con funciones de oficina o entrenamiento y capacidad de combate, y C con apoyo. También existe Clan Peluche-A-1 como unidad destacada/más fuerte. Hay descripciones anteriores que difieren sobre si B se dedica a oficina o entrenamiento; ese matiz requiere confirmación del propietario antes de tratarlo como una única definición definitiva.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "reglas-dominios-no-universales",
  "name": "Reglas particulares de cada dominio",
  "aliases": [
   "reglas de dominios",
   "dominios sin reglas universales"
  ],
  "category": "Reglas",
  "status": "canon",
  "tags": [
   "dominio",
   "choque",
   "defensa",
   "reglas"
  ],
  "description": "Los dominios no tienen un conjunto universal de reglas que aplique idénticamente a todos. Sus efectos dependen de cada dominio y de su configuración. Pueden chocar directamente entre sí. No existen técnicas que atraviesen automáticamente cualquier defensa; no debe afirmarse que una técnica ignora todas las defensas sin una regla específica confirmada.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "multiverso-jujit",
  "name": "Multiverso JUJIT",
  "aliases": [
   "JUJIT"
  ],
  "category": "Multiversos",
  "status": "canon",
  "tags": [
   "multiverso",
   "cosmoverso",
   "universos",
   "clan peluche"
  ],
  "description": "JUJIT es un multiverso que se creó por sí mismo y es uno entre muchos multiversos. Se crean muchos multiversos más cada año. El cosmoverso contiene/abarca los multiversos. No confundir JUJIT con Clan Peluche: Clan Peluche es una organización protectora que opera en el universo 1A.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "universos-esferas-y-registro",
  "name": "Universos: esferas, números y registro",
  "aliases": [
   "numero de universo",
   "esferas de universos",
   "registro de universo"
  ],
  "category": "Cosmología",
  "status": "canon",
  "tags": [
   "universos",
   "esferas",
   "numeracion",
   "registro",
   "riesgo"
  ],
  "description": "Los universos se representan como esferas para explicar su estructura; esa representación no significa que sean canicas físicas ni que las canicas creen universos. El número de cada universo es su número de registro/creación. Las letras que acompañan al número indican el nivel de riesgo del universo.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "clasificacion-riesgo-universos",
  "name": "Clasificación de riesgo de universos",
  "aliases": [
   "letras de universo",
   "riesgo A B C D E F G"
  ],
  "category": "Cosmología",
  "status": "canon",
  "tags": [
   "universos",
   "riesgo",
   "seguridad",
   "1A",
   "clasificacion"
  ],
  "description": "Las letras de los universos indican riesgo: A = seguro; B = riesgo leve; C = riesgo medio; D = altamente riesgoso; E = peligroso; F = letal; G = casi imposible sobrevivir. El universo 1A es seguro.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "universo-1a",
  "name": "Universo 1A",
  "aliases": [
   "1A",
   "universo principal"
  ],
  "category": "Universos",
  "status": "canon",
  "tags": [
   "universo",
   "seguro",
   "clan peluche",
   "primero"
  ],
  "description": "El universo 1A es el universo seguro donde opera Clan Peluche y es el primer universo creado según el registro indicado por el propietario. La letra A señala riesgo seguro.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "puente-de-universos",
  "name": "Puente de Universos",
  "aliases": [
   "puente multiversal",
   "puente"
  ],
  "category": "Cosmología",
  "status": "canon",
  "tags": [
   "multiverso",
   "universos",
   "viajes",
   "proteccion"
  ],
  "description": "El Puente de Universos es una conexión multiversal casi irrompible que permite entrar a cualquier universo. Clan Peluche lo vigila, protege y controla. No se han detallado aquí todas sus reglas de uso ni quién puede atravesarlo.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "desaparicion-de-universos-en-jujit",
  "name": "Desaparición de universos dentro de JUJIT",
  "aliases": [
   "universo desaparecido",
   "salir de JUJIT"
  ],
  "category": "Cosmología",
  "status": "canon",
  "tags": [
   "universos",
   "JUJIT",
   "desaparicion",
   "borrado"
  ],
  "description": "Un universo puede desaparecer definitivamente al salir de JUJIT. Cuando ocurre, todo lo que contiene desaparece absolutamente, sin importar el poder o resistencia de sus habitantes. También pueden aparecer universos nuevos cuando se añaden a JUJIT. No se debe inventar un método para sobrevivir a esa desaparición.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "cosmoversos-rama",
  "name": "Cosmoversos Rama",
  "aliases": [
   "cosmoverso rama",
   "ramas cosmoverso"
  ],
  "category": "Cosmoversos",
  "status": "canon",
  "tags": [
   "cosmoverso",
   "rama",
   "pendiente"
  ],
  "description": "El propietario ha mencionado la existencia de cosmoversos Rama. Su estructura, diferencias, reglas y relación exacta con los cosmoversos ordinarios todavía no están descritas; Mon IA debe reconocer el término y marcar los detalles como pendientes.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "viajeros-multiversales",
  "name": "Viajeros multiversales conocidos",
  "aliases": [
   "viajeros del multiverso",
   "viaje multiversal"
  ],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "multiverso",
   "viajeros",
   "mone",
   "zorry",
   "mone oscuro"
  ],
  "description": "Los únicos personajes identificados por el propietario como viajeros que atravesaron el multiverso son Mone, Zorry y Mone Oscuro. No atribuir esa capacidad a otros personajes sin confirmación.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "mone-oscuro",
  "name": "Mone Oscuro",
  "aliases": [
   "Mone oscuro",
   "contraparte oscura de Mone"
  ],
  "category": "Personajes",
  "status": "canon",
  "tags": [
   "personajes",
   "temporada 5",
   "antagonista",
   "viajero multiversal"
  ],
  "description": "Mone Oscuro es la versión malvada/contraparte oscura de Mone y forma parte de los acontecimientos de la temporada 5. Se ha descrito con una apariencia o esquema blanco y negro, poderes relacionados con los de Mone y comunicación por pensamiento. También se dijo en una explicación que sería algo más poderoso que Mone, pero eso entra en conflicto con la regla absoluta de que nadie puede derrotar a Mone; por tanto, no afirmar que Mone Oscuro pueda vencerlo hasta que el propietario aclare cómo encajan ambas afirmaciones.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "temporadas-clan-peluche",
  "name": "Temporadas e historias principales",
  "aliases": [
   "temporadas",
   "enemigos por temporada"
  ],
  "category": "Historia",
  "status": "canon",
  "tags": [
   "historia",
   "temporadas",
   "maldiciones",
   "pingüis",
   "mone oscuro"
  ],
  "description": "Arcos de enemigos comunicados por el propietario: Temporada 1, maldiciones y hechiceros malos; Temporada 2, Pingüis; Temporada 3, maldiciones más fuertes; Temporada 4, guerra contra maldiciones y jefes de maldiciones; Temporada 5, Mone Oscuro (en curso según la última actualización). No inventar finales ni acontecimientos no descritos.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "libros-clan-peluche",
  "name": "Libros oficiales de Clan Peluche",
  "aliases": [
   "Clan Peluche 1",
   "Clan Peluche 2",
   "Clan Peluche 3 Guía"
  ],
  "category": "Historia",
  "status": "canon",
  "tags": [
   "libros",
   "historia",
   "guia"
  ],
  "description": "El propietario ha mencionado tres libros: «Clan Peluche 1», «Clan Peluche 2» y «Clan Peluche 3 Guía». No se debe inventar el contenido de capítulos que no haya sido proporcionado.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "rango-trabajador",
  "name": "Rango Trabajador",
  "aliases": [
   "Trabajador",
   "rango de trabajador"
  ],
  "category": "Rangos y jerarquías",
  "status": "canon",
  "tags": [
   "rangos",
   "trabajadores",
   "jerarquia"
  ],
  "description": "Trabajador es un rango reservado exclusivamente para trabajadores. No se han detallado aquí todos sus niveles, beneficios ni equivalencia destructiva con los 15 grados de combate.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "reglas-pertenencia-clanes",
  "name": "Pertenencia, traslado y expulsión de clanes",
  "aliases": [
   "cambiar de clan",
   "dos clanes",
   "expulsion de clan"
  ],
  "category": "Clanes",
  "status": "canon",
  "tags": [
   "clanes",
   "pertenencia",
   "rey",
   "lider",
   "registro",
   "expulsion"
  ],
  "description": "Una persona puede pertenecer a dos clanes, pero solo puede ser rey/líder de uno. Quien pertenece a dos clanes necesita al menos una técnica de cada clan. Un miembro expulsado/prohibido no puede regresar al clan. El traslado voluntario a otro clan se realiza mediante registro.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "regla-clan-peluche-organizacion",
  "name": "Clan Peluche es una organización, no un universo",
  "aliases": [
   "Clan Peluche",
   "organizacion protectora"
  ],
  "category": "Reglas",
  "status": "canon",
  "tags": [
   "organizacion",
   "universo 1A",
   "canon"
  ],
  "description": "Clan Peluche es una organización protectora que opera en el universo 1A. No es el universo completo ni debe confundirse con JUJIT o con el cosmoverso.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "viajes-temporales",
  "name": "Viajes temporales",
  "aliases": [
   "viaje en el tiempo",
   "viajes en el tiempo"
  ],
  "category": "Cosmología",
  "status": "canon",
  "tags": [
   "tiempo",
   "viajes",
   "pendiente"
  ],
  "description": "El propietario ha mencionado que existen viajes temporales en este escenario. No se han especificado reglas, límites, paradojas ni personajes capaces de realizarlos; esos detalles deben tratarse como pendientes.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "contrapartes-de-usuarios",
  "name": "Contrapartes de usuarios",
  "aliases": [
   "contraparte",
   "version malvada",
   "version buena"
  ],
  "category": "Monstruos",
  "status": "canon",
  "tags": [
   "maldiciones",
   "usuarios",
   "tecnicas",
   "5%",
   "contraparte"
  ],
  "description": "Existen versiones contrapuestas de usuarios que poseen técnicas. Casi siempre son maldiciones; suelen estar deformadas y ser agresivas, y se han descrito como aproximadamente un 5% más débiles que el usuario correspondiente. No se debe asumir que todas las contrapartes tienen exactamente las mismas características sin revisar el caso concreto.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "bosque-de-maldiciones",
  "name": "Bosque de Maldiciones",
  "aliases": [
   "bosque maldito"
  ],
  "category": "Lugares",
  "status": "canon",
  "tags": [
   "maldiciones",
   "bosque",
   "lugar"
  ],
  "description": "El Bosque de Maldiciones apareció espontáneamente. No se han confirmado aquí su tamaño, ubicación exacta, origen adicional ni todas las criaturas que contiene.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "sistemas-de-poder-adaptados",
  "name": "Sistemas de poder adaptados",
  "aliases": [
   "poderes de Jujutsu Kaisen",
   "poderes de Hunter x Hunter"
  ],
  "category": "Poderes",
  "status": "canon",
  "tags": [
   "kunan",
   "tecnicas",
   "sistemas de poder",
   "adaptaciones"
  ],
  "description": "En Clan Peluche existen poderes y técnicas inspirados o adaptados de sistemas de otras obras, incluyendo conceptos de Jujutsu Kaisen y Hunter × Hunter. En Clan Peluche se rigen por el canon y el sistema Kunan; no se deben importar automáticamente todas las reglas originales de esas franquicias.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 },
 {
  "id": "existencia-y-posibilidad-de-poderes",
  "name": "Existencia y posibilidad de poderes",
  "aliases": [
   "todos los poderes",
   "poderes imaginables",
   "poderes posibles"
  ],
  "category": "Poderes",
  "status": "canon",
  "tags": [
   "poderes",
   "transferencia",
   "mone"
  ],
  "description": "En el universo de Clan Peluche existen todos los poderes imaginables. Pocos individuos pueden llegar a poseerlos todos. Los poderes pueden compartirse o transferirse, pero las transferencias aplican la pérdida de capacidad documentada en la entrada correspondiente.",
  "relations": [],
  "sources": "Canon recuperado de las explicaciones del propietario de Clan Peluche; diciembre de 2026."
 }
];

/** Huellas (SHA-256, 24 caracteres) de descripciones antiguas que se pueden actualizar sin pisar ediciones del propietario. */
export const LEGACY_HASHES: Record<string, string[]> = {
 "calamidad-alto": [
  "2a085c22a8452ff291a0ff64"
 ],
 "calamidad-alto-numero-2": [
  "e76581697908f965b53013b9"
 ],
 "cosmologia": [
  "70bc98b954996811b6df9d65"
 ],
 "don-ardilla": [
  "14c3c06223f8dc5aec8d852d"
 ],
 "fundacion-clan-peluche": [
  "9836804abec64ab4c0e95d33"
 ],
 "grado-4": [
  "44493839586035ec1188bf7a"
 ],
 "jerarquia-cosmologica": [
  "2e7b236bfa49fa82d90c992a"
 ],
 "kunan": [
  "4423eb8970df302795428153"
 ],
 "leopardito": [
  "093cd6ed639de87a7cb92851",
  "6615c64188ab64248010f7e8"
 ],
 "los-ocho-maestros": [
  "525ea4f50a1f4a93e9d7651f",
  "5ebb71ed5536756b6ee2aba5"
 ],
 "mone": [
  "51421a864945185288bc56b3",
  "6edf09ae1e5eb05aee41c088",
  "b70da748877a455c28ad32ed"
 ],
 "mone-chocolate": [
  "79e2ac45a7be6270dae27a00"
 ],
 "mone-telarana": [
  "6241b348151a9e7ec53cf9d0"
 ],
 "rangos-kunan": [
  "166490433c28fd7061c95fba"
 ],
 "universo-a1": [
  "4f57ef4b8a6263c0cf74d327"
 ],
 "zorry": [
  "8c6db4aab85debbf1e5ff122",
  "8f927f20408f129f3bda8d43",
  "9066b00a674c4c1f2e6081a6",
  "b3af4a366c0b86391a5dfe0f"
 ]
};
