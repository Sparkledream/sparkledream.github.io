// Picture search by mood. People search for a feeling ("soft life"), but photo libraries only know things ("candle").
// Each mood lists other words people use for it, the photo tags to look for (any of them), and what we tell the person.
// `words` is for moods where every word has to match. `work` keeps desks and laptops, which are left out of every other mood.
const MOODS=[
{name:'soft life',also:'soft girl, soft girl era, self care, pampering, pamper, spa day, rest, restful, relax, relaxation, peace, peaceful, slow living, ease',tags:'bathtub|robe|hammock|peonies|massage|towels|lavender',say:'baths, robes, massages and hammocks'},
{name:'slow mornings',also:'slow morning, morning routine, sunday morning, lazy morning, lazy sunday, good morning',tags:'pancakes|croissant|breakfast|waffles|bed|sunrise',say:'breakfast, unmade beds and sunrise'},
{name:'cozy apartment',also:'cozy, cozy home, first apartment, my own place, dream apartment, new apartment, home decor, interior, interiors, home',tags:'livingroom|sofa|couch|armchair|bookshelf|fireplace|loft',say:'living rooms, sofas, bookshelves and fireplaces'},
{name:'dream house',also:'dream home, new house, buy a house, homeowner, house, cottagecore, country life',tags:'cottage|cabin|villa|porch|farmhouse|mansion',say:'cottages, cabins, villas and porches'},
{name:'main character',also:'main character energy, that girl, it girl, confidence, confident, glow up, new me, best self',tags:'sunglasses|convertible|leatherjacket|dancer|ballet|rooftop',say:'sunglasses, convertibles, dancers and rooftops'},
{name:'women founders',also:'woman founder, female founder, female founders, girl boss, girlboss, boss lady, women in business, women leaders, women ceos',words:'woman business',say:'women at work and running the show',work:true},
{name:'run a business',also:'boss, be my own boss, own boss, ceo, founder, entrepreneur, entrepreneurship, start a business, own business, small business, business owner, startup',tags:'entrepreneur|startup|cafe|bakery|florist|whiteboard|barista',say:'coffee, teamwork and big plans on whiteboards',work:true},
{name:'dream job',also:'job, new job, career, promotion, success, successful, ambition, work',tags:'workspace|teamwork|skyscraper|handshake',say:'workspaces, teams and tall buildings',work:true},
{name:'money',also:'wealth, wealthy, rich, abundance, abundant, financial freedom, luxury, savings, pay off debt',tags:'yacht|champagne|jewelry|necklace|mansion|sportscar',say:'yachts, champagne, jewelry and big houses'},
{name:'dinner with friends',also:'friendship, friends, community, dinner party, girls night, hosting, chosen family',tags:'picnic|campfire|toast|cheers|friends|wine',say:'toasts, picnics and campfires'},
{name:'family',also:'motherhood, fatherhood, mom life, being a parent, parenthood, parenting, start a family, kids',tags:'family|mother|father|baby|siblings|grandmother',say:'parents, babies and grandparents'},
{name:'romance',also:'love, in love, date night, relationship, marriage, get married, soulmate, partner',tags:'wedding|holdinghands|bride|roses|valentine|engagement',say:'weddings, roses and holding hands'},
{name:'ocean light',also:'ocean, sea, beach life, beach day, coastal, coastal grandmother, island life, by the sea',tags:'surfer|surfing|lighthouse|palmtrees|waves|coast',say:'waves, surfers, lighthouses and palm trees'},
{name:'mountain road trip',also:'road trip, roadtrip, adventure, adventures, van life, open road, explore, exploring',tags:'roadtrip|highway|van|canyon|tent|campfire',say:'highways, vans, tents and canyons'},
{name:'travel',also:'see the world, travel more, passport, abroad, wanderlust, vacation, holiday, trips',tags:'airplane|suitcase|passport|map|paris|london',say:'airplanes, maps, suitcases and old cities'},
{name:'italian summer',also:'european summer, euro summer, mediterranean, tuscany, amalfi coast, la dolce vita',tags:'italy|venice|vineyard|rome|greece|gelato|vespa',say:'Italy, Greece, vineyards and gelato'},
{name:'big city',also:'city life, city girl, new york, nyc, downtown, move to the city',tags:'taxi|subway|brooklyn|bridge|skyline',say:'skylines, bridges and the subway'},
{name:'dance floor',also:'dancing, party, night out, nightlife, disco, go dancing',tags:'dancing|disco|nightclub|dj|discoball|dancer',say:'dancers, DJs and disco lights'},
{name:'live music',also:'music, rock and roll, band, festival, festivals, make music',tags:'guitar|concert|vinyl|drums|singer|piano',say:'guitars, vinyl, drums and concerts'},
{name:'reading nook',also:'read more, reading, books, bookworm, dark academia, bookish',tags:'library|bookstore|bookshelf|novel|typewriter|books',say:'books, libraries and typewriters'},
{name:'learn something',also:'learning, school, college, graduate, graduation, degree, study, studying, education, go back to school',tags:'graduation|classroom|chalkboard|student|library',say:'books, classrooms and libraries'},
{name:'creativity',also:'creative, artist, make art, make things, craft, crafts, art studio, creative life',tags:'paintbrush|watercolor|pottery|sewing|crayons|knitting',say:'paint, pottery, sewing and knitting'},
{name:'get strong',also:'fitness, workout, work out, strong, strength, exercise, get fit, get in shape, marathon',tags:'gym|weights|boxing|cycling|running|climbing',say:'running, weights, boxing and climbing'},
{name:'wellness',also:'health, healthy, well being, wellbeing, meditation, mindfulness, calm, balance, inner peace, zen',tags:'yoga|meditation|waterfall|zen|smoothie',say:'yoga, meditation, smoothies and waterfalls'},
{name:'eat well',also:'healthy food, healthy eating, cooking, cook more, food, baking, cook at home',tags:'vegetables|cooking|baking|salad|fruit|kitchen',say:'vegetables, baking and fresh fruit'},
{name:'garden',also:'gardening, grow things, plants, plant mom, plant parent, flowers, green thumb',tags:'succulents|greenhouse|tulips|wildflowers|cactus',say:'greenhouses, tulips, wildflowers and cactus'},
{name:'nature',also:'outdoors, outside, touch grass, off the grid, fresh air, get outside',tags:'waterfall|meadow|fog|hiking|lake',say:'lakes, trails, meadows and fog'},
{name:'freedom',also:'free, no plans, quit my job, wild, brave, bravery, fearless, courage',tags:'motorcycle|sailboat|sailing|cliff|desert',say:'open roads, cliffs, deserts and sailboats'},
{name:'spiritual',also:'faith, spirituality, god, gratitude, grateful, soul, healing, hope',tags:'church|cathedral|buddha|praying|prayer|monk',say:'churches, temples and prayer'},
{name:'magic',also:'magical, dreamy, dreams, dream, dream big, cosmic, astrology, witchy, whimsy',tags:'milkyway|aurora|moon|fireworks|sparkler',say:'the moon, the Milky Way, auroras and fireworks'},
{name:'retro',also:'vintage, seventies, 70s, nostalgia, nostalgic, old school, groovy, psychedelic, funky',tags:'polaroid|cassette|neon|typewriter|retro|vinyl|convertible',say:'vinyl, typewriters, neon and old cars'},
{name:'joy',also:'joyful, happy, happiness, fun, play, playful, colorful, colourful, color, colour, laughter',tags:'carnival|ferriswheel|laughing|balloons|confetti|graffiti',say:'carnivals, balloons, murals and people laughing'},
{name:'cozy season',also:'autumn, fall, sweater weather, fall vibes',tags:'pumpkin|scarf|knitting|cocoa|acorn|autumn',say:'pumpkins, scarves and autumn leaves'},
{name:'winter',also:'snow day, cozy winter, winter wonderland, ski trip',tags:'skiing|snowboard|frost|snowman|snowflake',say:'skiing, frost and falling snow'},
{name:'summer',also:'summertime, pool day, sunshine, hot girl summer, summer vibes',tags:'pool|icecream|watermelon|sunflowers|popsicle|beachball',say:'pools, ice cream, watermelon and sunflowers'},
{name:'pets',also:'pet, animals, get a pet, fur baby',tags:'kitten|puppy|horse|cat',say:'puppies, cats and horses'},
{name:'style',also:'fashion, clothes, wardrobe, outfit, outfits, closet, dress better, street style',tags:'handbag|boutique|denim|jewelry|sneakers|heels',say:'denim, sneakers, handbags and jewelry'}];

// Words that say nothing about the picture are dropped, so "my Soft-Life vibes!" and "soft life" are the same search. For a mood, only a whole match counts: "rich chocolate cake" is not about money
const bare=s=>s.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu,' ').replace(/\b(my|a|an|the|vibes?|aesthetic|energy|mood|goals?|inspo|inspiration|ideas?|pictures?|photos?|of)\b/g,' ').replace(/\s+/g,' ').trim();
const moodWords=new Map(MOODS.flatMap(m=>[m.name,...m.also.split(', ')].map(w=>[bare(w)||w,m])));
const moodOf=q=>moodWords.get(bare(q))||null;

// The same mood for Pixabay, which wants plain words and at most 100 letters: "living room or sofa or couch"
const TWO=/(living|leather|holding|palm|road|milky|ferris|ice|beach|disco|sports)(?=(room|jacket|hands|trees|trip|way|wheel|cream|ball|car)\b)/g;
const plainly=m=>m.words||m.tags.replace(TWO,'$1 ').split('|').reduce((a,t)=>a.length+t.length>95?a:a+' or '+t);

// The library's own filter misses these, and families use this site
const UNFIT=/\b(sexy?|sensual|erotic\w*|lingerie|underwear|nudes?|nudity|naked|topless|thong|butt|intimate|guns?|rifle|pistol|cigarettes?|smoking)\b/i;
const DESK=/\b(laptops?|computers?|macbook\w*|business\w*|corporate|finance|marketing|newspapers?|charts?|office)\b/i;
const said=p=>[p.title,...(p.tags||[])].join(' ');
// What to show from one page of results. The library sends its favourites first, often ten of one thing,
// so a mood takes turns between its tags. Desks go last, and only when there is little else.
const sift=(list,mood)=>{list=list.filter(p=>!UNFIT.test(said(p)));if(!mood)return list;
  const desks=list.filter(p=>DESK.test(said(p))&&!mood.work),rest=list.filter(p=>!desks.includes(p)),T=mood.tags?.split('|'),piles=new Map((T||[]).map(t=>[t,[]]));
  for(const p of rest){const k=T?T.filter(t=>p.tags?.includes(t)).sort((a,b)=>piles.get(a).length-piles.get(b).length)[0]||'':p.by;piles.has(k)||piles.set(k,[]);piles.get(k).push(p)} // no tags: take turns between photographers
  const out=[];while(out.length<rest.length)for(const p of piles.values())if(p.length)out.push(p.shift());
  return [...out,...desks.slice(0,Math.max(0,12-out.length))]};
if(typeof module==='object')module.exports={MOODS,moodOf,sift,plainly};
