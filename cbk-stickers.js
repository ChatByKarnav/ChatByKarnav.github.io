/* ChatByKarnav Original Sticker Pack — original vector artwork, no third-party assets. */
(() => {
  const items = [
    ["Sunny Smile","Faces","#FFD45E","round"],["Giggle Burst","Faces","#FFB85C","round"],["Big Tears","Faces","#7CCBFF","round"],["Surprised Buddy","Faces","#FFC86B","round"],
    ["Sleepy Moon","Faces","#A9B8F5","round"],["Cool Buddy","Faces","#75C8F2","round"],["Heart Eyes","Faces","#FF8DA8","heart"],["Thinking Pal","Faces","#E7B5FF","round"],
    ["Wink","Faces","#B5E986","round"],["Blushy","Faces","#FF9DB5","round"],["Party Pop","Faces","#FFD15A","star"],["Shy Smile","Faces","#F6B4D5","round"],
    ["Hello Wave","Reactions","#9DD8FF","round"],["Thumbs Up","Reactions","#FFC56A","round"],["You Rock","Reactions","#B9A3FF","star"],["Big Hug","Reactions","#FFA4B9","heart"],
    ["Love You","Reactions","#FF7198","heart"],["High Five","Reactions","#FFD17A","round"],["Fire Power","Reactions","#FF8B4D","flame"],["Sparkle Magic","Reactions","#A9A4FF","star"],
    ["Rainbow Pal","Nature","#8DD7FF","cloud"],["Happy Sun","Nature","#FFD45E","sun"],["Sleepy Moon","Nature","#A7B7F2","moon"],["Rainy Cloud","Nature","#8BC7F4","cloud"],
    ["Bloom","Nature","#FF9EC8","flower"],["Little Cactus","Nature","#83D49A","plant"],["Mushroom Pal","Nature","#F58A82","mushroom"],["Magic Star","Nature","#FFE078","star"],
    ["Berry Sweet","Food","#F56F87","berry"],["Melon Smile","Food","#76C98D","melon"],["Pizza Party","Food","#FFC16B","pizza"],["Burger Buddy","Food","#DCA06C","burger"],
    ["Cupcake","Food","#F5A8D1","cupcake"],["Ice Cream","Food","#9CDCF5","icecream"],["Donut Pal","Food","#E8A3D5","donut"],["Juice Box","Food","#FFB85C","juice"],
    ["Gift Surprise","Celebration","#F37D8F","gift"],["Balloon Buddy","Celebration","#8DCBFF","balloon"],["Trophy Time","Celebration","#FFD15A","trophy"],["Party Confetti","Celebration","#B8A2FF","star"],
    ["Soccer Star","Play","#A7D98C","ball"],["Basketball","Play","#F6A45E","ball"],["Game Champ","Play","#9C9BF5","game"],["Music Note","Play","#D3A0F3","music"],
    ["Rocket Zoom","Space","#F49A8D","rocket"],["UFO Friend","Space","#91D6EA","ufo"],["Planet Pal","Space","#B6A4F2","planet"],["Shooting Star","Space","#FFE078","star"],
    ["Tiny Dragon","Creatures","#F18B6F","dragon"],["Unicorn Dream","Creatures","#EBA8E4","unicorn"],["Panda Pal","Creatures","#D5DCE8","panda"],["Fox Friend","Creatures","#F3A16B","fox"],
    ["Happy Pup","Creatures","#DCA879","dog"],["Kitty Cat","Creatures","#F2B1A0","cat"],["Froggy","Creatures","#86D69B","frog"],["Penguin Pal","Creatures","#A7C8EA","penguin"],
    ["Lion Cub","Creatures","#F3C36D","lion"],["Turtle Buddy","Creatures","#80CDA2","turtle"],["Busy Bee","Creatures","#F7D35E","bee"],["Butterfly","Creatures","#B8A5F5","butterfly"],
    ["Friendly Ghost","Creatures","#DDEBFF","ghost"],["Robot Buddy","Creatures","#9CCDEB","robot"],["Little Alien","Creatures","#A8D98C","alien"],["King Crown","CBK","#FFD45E","crown"],
    ["Royal Castle","CBK","#B5A7EF","castle"],["Magic Wand","CBK","#B8A2FF","wand"],["CBK Champion","CBK","#FFD45E","crown"],["Rainbow Rocket","CBK","#91CFFF","rocket"]
  ];
  const palettes = ["#FF718C","#FFB45E","#FFD45E","#8BD5A6","#78C8F5","#A99AF4","#E9A1D2"];
  const shape = (kind, color) => {
    if (kind==="heart") return '<path d="M160 265S35 185 55 105C72 38 145 54 160 105C180 50 250 42 270 105C292 185 160 265 160 265Z" fill="'+color+'" stroke="#65465B" stroke-width="9" stroke-linejoin="round"/>';
    if (kind==="star") return '<path d="M160 35L194 112 278 120 215 178 233 262 160 220 87 262 105 178 42 120 126 112Z" fill="'+color+'" stroke="#65465B" stroke-width="9" stroke-linejoin="round"/>';
    if (kind==="cloud") return '<path d="M65 220C25 205 35 145 80 135C75 70 155 48 185 100C235 72 285 120 270 165C310 205 270 235 235 235H80Z" fill="'+color+'" stroke="#52617A" stroke-width="9"/>';
    if (kind==="sun") return '<circle cx="160" cy="160" r="92" fill="'+color+'" stroke="#765C35" stroke-width="9"/><path d="M160 25V5M160 315V295M25 160H5M315 160H295M65 65L48 48M255 255L272 272M255 65L272 48M65 255L48 272" stroke="#E9A83D" stroke-width="16" stroke-linecap="round"/>';
    if (kind==="moon") return '<path d="M225 45C130 55 80 150 115 225C145 290 230 285 275 230C200 250 135 190 150 120C160 85 190 58 225 45Z" fill="'+color+'" stroke="#5B5D85" stroke-width="9"/>';
    if (kind==="flame") return '<path d="M160 25C190 85 260 105 250 195C245 260 205 292 155 290C80 285 45 225 75 160C95 120 125 105 120 65C145 85 150 105 150 125C180 95 175 60 160 25Z" fill="'+color+'" stroke="#8D5141" stroke-width="9"/>';
    if (kind==="flower") return '<g fill="'+color+'" stroke="#78546A" stroke-width="8"><circle cx="160" cy="82" r="48"/><circle cx="225" cy="130" r="48"/><circle cx="200" cy="205" r="48"/><circle cx="120" cy="205" r="48"/><circle cx="95" cy="130" r="48"/></g><circle cx="160" cy="150" r="42" fill="#FFD45E" stroke="#78546A" stroke-width="8"/>';
    if (kind==="crown") return '<path d="M45 220L30 90 105 145 160 45 215 145 290 90 275 220Z" fill="'+color+'" stroke="#765C35" stroke-width="9" stroke-linejoin="round"/><rect x="45" y="220" width="230" height="42" rx="14" fill="#F7B84D" stroke="#765C35" stroke-width="9"/>';
    if (kind==="ghost") return '<path d="M65 265V135C65 10 255 10 255 135V265L210 235 175 265 135 235 95 265Z" fill="'+color+'" stroke="#64718C" stroke-width="9" stroke-linejoin="round"/>';
    if (kind==="robot") return '<rect x="55" y="65" width="210" height="205" rx="52" fill="'+color+'" stroke="#52617A" stroke-width="9"/><path d="M160 65V35M145 35H175" stroke="#52617A" stroke-width="10" stroke-linecap="round"/><circle cx="160" cy="27" r="13" fill="#FF718C"/>';
    if (kind==="berry") return '<path d="M160 65C75 45 45 120 75 200C100 265 145 290 160 292C175 290 220 265 245 200C275 120 245 45 160 65Z" fill="'+color+'" stroke="#7A4E5A" stroke-width="9"/><path d="M160 75L120 35 150 48 160 20 175 48 205 35 175 80" fill="#78C98B" stroke="#567A58" stroke-width="8"/>';
    if (kind==="donut") return '<circle cx="160" cy="160" r="112" fill="'+color+'" stroke="#815C6D" stroke-width="10"/><circle cx="160" cy="160" r="43" fill="#F8E5D1" stroke="#815C6D" stroke-width="8"/>';
    if (kind==="ball") return '<circle cx="160" cy="160" r="112" fill="'+color+'" stroke="#5D5965" stroke-width="10"/><path d="M60 80L125 115 115 195 50 225M260 80L195 115 205 195 270 225M125 115L195 115M115 195L205 195" fill="none" stroke="#5D5965" stroke-width="9"/>';
    if (kind==="rocket") return '<path d="M160 25C235 65 260 145 220 220L160 275 100 220C60 145 85 65 160 25Z" fill="'+color+'" stroke="#59617C" stroke-width="9"/><path d="M100 215L55 265 120 250M220 215L265 265 200 250" fill="#FF9B65" stroke="#59617C" stroke-width="9"/>';
    if (kind==="cat"||kind==="fox"||kind==="panda") return '<path d="M55 130L48 45 120 85Q160 65 200 85L272 45 265 130Q290 220 160 270Q30 220 55 130Z" fill="'+color+'" stroke="#5E5260" stroke-width="9" stroke-linejoin="round"/>';
    if (kind==="bunny") return '<ellipse cx="115" cy="70" rx="34" ry="75" fill="'+color+'" stroke="#5E5260" stroke-width="9"/><ellipse cx="205" cy="70" rx="34" ry="75" fill="'+color+'" stroke="#5E5260" stroke-width="9"/><circle cx="160" cy="175" r="112" fill="'+color+'" stroke="#5E5260" stroke-width="9"/>';
    if (kind==="bee") return '<ellipse cx="160" cy="170" rx="95" ry="110" fill="'+color+'" stroke="#69563E" stroke-width="9"/><path d="M105 85L105 255M160 62V278M215 85V255" stroke="#69563E" stroke-width="17"/><ellipse cx="90" cy="65" rx="45" ry="30" fill="#D8F2FF" stroke="#71839A" stroke-width="7"/><ellipse cx="230" cy="65" rx="45" ry="30" fill="#D8F2FF" stroke="#71839A" stroke-width="7"/>';
    if (kind==="trophy") return '<path d="M105 55H215V135C215 205 190 225 160 225S105 205 105 135Z" fill="'+color+'" stroke="#765C35" stroke-width="9"/><path d="M105 85H55V120Q55 175 125 175M215 85H265V120Q265 175 195 175M160 225V270M110 270H210" fill="none" stroke="#765C35" stroke-width="12" stroke-linecap="round"/>';
    if (kind==="castle") return '<path d="M45 270V105H85V65H125V105H195V65H235V105H275V270Z" fill="'+color+'" stroke="#5C577D" stroke-width="9"/><path d="M135 270V195Q160 150 185 195V270" fill="#FFE5A6" stroke="#5C577D" stroke-width="8"/>';
    if (kind==="mushroom") return '<path d="M35 145C35 45 285 45 285 145Z" fill="'+color+'" stroke="#765B60" stroke-width="9"/><path d="M125 145V270Q160 292 195 270V145" fill="#F6E6D7" stroke="#765B60" stroke-width="9"/>';
    if (kind==="pizza") return '<path d="M45 65L285 65 160 285Z" fill="'+color+'" stroke="#765B35" stroke-width="10" stroke-linejoin="round"/><circle cx="140" cy="125" r="18" fill="#F16E65"/><circle cx="210" cy="130" r="18" fill="#F16E65"/><circle cx="160" cy="205" r="18" fill="#F16E65"/>';
    if (kind==="gift") return '<rect x="55" y="125" width="210" height="145" rx="15" fill="'+color+'" stroke="#765C5C" stroke-width="9"/><rect x="40" y="95" width="240" height="48" rx="12" fill="#FFE18A" stroke="#765C5C" stroke-width="9"/><path d="M160 95C85 20 75 95 160 110C245 95 235 20 160 95V270" fill="none" stroke="#D65D7A" stroke-width="18"/>';
    if (kind==="planet") return '<circle cx="160" cy="160" r="78" fill="'+color+'" stroke="#5C587D" stroke-width="9"/><ellipse cx="160" cy="160" rx="145" ry="48" fill="none" stroke="#E7A8E8" stroke-width="18" transform="rotate(-22 160 160)"/>';
    if (kind==="ufo") return '<ellipse cx="160" cy="180" rx="135" ry="65" fill="'+color+'" stroke="#56617A" stroke-width="9"/><path d="M90 145Q90 50 160 50Q230 50 230 145Z" fill="#A7DDF5" stroke="#56617A" stroke-width="9"/>';
    if (kind==="music") return '<path d="M190 55V220Q190 270 130 270Q75 270 95 225Q110 195 160 205V90L265 65V205Q265 255 205 255" fill="'+color+'" stroke="#5B5878" stroke-width="12" stroke-linejoin="round"/>';
    if (kind==="game") return '<path d="M70 115Q160 70 250 115L285 220Q295 275 245 265L195 220H125L75 265Q25 275 35 220Z" fill="'+color+'" stroke="#53566E" stroke-width="10"/><path d="M95 155V205M70 180H120" stroke="#53566E" stroke-width="13" stroke-linecap="round"/><circle cx="220" cy="165" r="12" fill="#FF718C"/><circle cx="245" cy="195" r="12" fill="#FFD45E"/>';
    if (kind==="butterfly") return '<path d="M150 155Q65 15 35 100Q5 200 145 205M170 155Q255 15 285 100Q315 200 175 205" fill="'+color+'" stroke="#5E587A" stroke-width="9"/><ellipse cx="160" cy="170" rx="18" ry="85" fill="#5D5878"/>';
    if (kind==="plant") return '<path d="M160 260V120M160 180Q45 170 80 75Q170 80 160 180M160 210Q275 205 245 110Q150 110 160 210" fill="'+color+'" stroke="#557B5C" stroke-width="10"/><path d="M75 260H245L225 300H95Z" fill="#D58F68" stroke="#765C52" stroke-width="9"/>';
    if (kind==="wand") return '<path d="M75 260L245 75" stroke="#8A6BD6" stroke-width="24" stroke-linecap="round"/><path d="M245 25L258 65 300 78 258 92 245 135 232 92 190 78 232 65Z" fill="'+color+'" stroke="#765C85" stroke-width="7"/>';
    if (kind==="icecream") return '<path d="M85 175L235 175 160 295Z" fill="#DDA46E" stroke="#765C52" stroke-width="9"/><circle cx="160" cy="125" r="78" fill="'+color+'" stroke="#765C85" stroke-width="9"/>';
    if (kind==="burger") return '<path d="M55 145Q55 45 160 45Q265 45 265 145Z" fill="'+color+'" stroke="#765C52" stroke-width="9"/><rect x="45" y="145" width="230" height="40" rx="15" fill="#75C98A" stroke="#765C52" stroke-width="8"/><path d="M55 190H265Q255 270 160 270Q65 270 55 190Z" fill="#DDA46E" stroke="#765C52" stroke-width="9"/>';
    return '<circle cx="160" cy="160" r="112" fill="'+color+'" stroke="#66556A" stroke-width="9"/>';
  };
  const face = (kind) => {
    if (["sun","moon","flower","plant","gift","trophy","castle","rocket","planet","ufo","music","game","wand","pizza","burger","icecream","donut","mushroom","ball","bee","butterfly","crown","star","flame"].includes(kind)) return '';
    if (kind==="panda") return '<ellipse cx="105" cy="145" rx="32" ry="42" fill="#4A4B55"/><ellipse cx="215" cy="145" rx="32" ry="42" fill="#4A4B55"/>';
    if (kind==="cat"||kind==="fox") return '<path d="M105 135Q125 115 145 140M175 140Q195 115 215 135" stroke="#5C4D52" stroke-width="9" fill="none" stroke-linecap="round"/>';
    if (kind==="ghost") return '<circle cx="120" cy="150" r="13" fill="#56617A"/><circle cx="200" cy="150" r="13" fill="#56617A"/><path d="M130 190Q160 215 190 190" stroke="#56617A" stroke-width="9" fill="none" stroke-linecap="round"/>';
    return '';
  };
  const stickers = items.map(([name,category,color,kind],i) => {
    const base = shape(kind,color);
    const faceBits = face(kind);
    const eyes = '<ellipse cx="122" cy="155" rx="11" ry="17" fill="#453F50"/><ellipse cx="198" cy="155" rx="11" ry="17" fill="#453F50"/><circle cx="126" cy="149" r="4" fill="#fff"/><circle cx="202" cy="149" r="4" fill="#fff"/>';
    const mouth = i%5===0 ? '<path d="M125 205Q160 240 195 205" stroke="#674C55" stroke-width="10" fill="none" stroke-linecap="round"/>' : i%5===1 ? '<ellipse cx="160" cy="207" rx="19" ry="25" fill="#A94E69"/>' : '<path d="M135 205Q160 220 185 205" stroke="#674C55" stroke-width="9" fill="none" stroke-linecap="round"/>';
    const cheeks = '<ellipse cx="88" cy="190" rx="20" ry="10" fill="#FF8EA8" opacity=".7"/><ellipse cx="232" cy="190" rx="20" ry="10" fill="#FF8EA8" opacity=".7"/>';
    const deco = i%3===0 ? '<path d="M42 65L53 42 64 65 87 76 64 87 53 110 42 87 19 76Z" fill="#FFF0A4"/>' : i%3===1 ? '<circle cx="265" cy="65" r="13" fill="#FFF0A4"/><circle cx="45" cy="245" r="9" fill="#FFF0A4"/>' : '<path d="M250 40L258 60 278 68 258 76 250 96 242 76 222 68 242 60Z" fill="#FFF0A4"/>';
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320"><g>'+base+faceBits+eyes+mouth+cheeks+deco+'</g></svg>';
    return {name,category,src:'data:image/svg+xml,'+encodeURIComponent(svg)};
  });
  window.CBK_STICKERS = Object.freeze(stickers);
})();
