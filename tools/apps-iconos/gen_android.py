# Genera CCIcons.kt (ImageVector de trazo desde los SVG de Lucide y de la web) y sustituye Icons.* en el código de Android.
import os, re, glob, sys
from picosvg.svg import SVG
S=os.path.dirname(os.path.abspath(__file__))
RAIZ=os.path.dirname(os.path.dirname(S))
L=os.environ.get('LUCIDE_ICONS', os.path.join(S, 'node_modules/lucide-static/icons'))
B=os.path.join(RAIZ, 'android-app/app/src/main/java/app/calendariociclismo/android')
# nombre Kotlin -> (fuente, relleno)
ICONS={
 'ChevronRight':('chevron-right',0),'ChevronLeft':('chevron-left',0),'ChevronDown':('chevron-down',0),'ChevronUp':('chevron-up',0),
 'ArrowLeft':('arrow-left',0),'ArrowRight':('arrow-right',0),'Trophy':('trophy',0),'Bell':('bell',0),'BellFilled':('bell',1),
 'Map':('map',0),'Calendar':('calendar',0),'Timer':('timer',0),'Close':('x',0),'File':('file',0),'Globe':('globe',0),
 'ListFilter':('list-filter',0),'Check':('check',0),'TrendingUp':('trending-up',0),'Info':('info',0),'Mountain':('mountain',0),
 'ArrowRightLeft':('arrow-right-left',0),'Grip':('grip',0),'FileText':('file-text',0),'Tv':('tv',0),'TvOff':('monitor-off',0),
 'Flag':('flag',0),'Search':('search',0),'FileDown':('file-down',0),'CircleX':('circle-x',0),'Moon':(f'{S}/svg/moon.svg',0),'Settings':('settings',0),
 'MapPin':('map-pin',0),'Heart':('heart',0),'HeartFilled':('heart',1),'CalendarX':('calendar-x',0),'Message':('message-square-text',0),
 'ArrowUpDown':('arrow-up-down',0),'Medal':('medal',0),'Sun':('sun',0),'Rewind':('rewind',0),'CircleCheck':('circle-check',0),'Contrast':('contrast',0),
 'TabToday':(f'{S}/svg/tab-today.svg',2),'TabResults':(f'{S}/svg/tab-results.svg',0),'TabVideos':(f'{S}/svg/tab-videos.svg',0),
 'TabTransfers':(f'{S}/svg/tab-transfers.svg',0),'TabCalendar':(f'{S}/svg/tab-calendar.svg',0),
 # Tira de documentos: los iconos de la web (`_ACT_SVGS` de js/shared/action-buttons.js).
 'AssetStartOrder':(f'{S}/svg/asset-start-order.svg',0),'AssetRoadbook':(f'{S}/svg/asset-roadbook.svg',0),
 'AssetTechnicalGuide':(f'{S}/svg/asset-technical-guide.svg',0),'AssetPorts':(f'{S}/svg/asset-ports.svg',0),
 'AssetSterrato':(f'{S}/svg/asset-sterrato.svg',0),
 # Tiempo: los iconos de la columna «Tiempo» de la web (`PATHS` de js/stage/weather.js).
 'WeatherSun':(f'{S}/svg/weather-sun.svg',0),'WeatherMoon':(f'{S}/svg/weather-moon.svg',0),'WeatherCloud':(f'{S}/svg/weather-cloud.svg',0),'WeatherCloudSun':(f'{S}/svg/weather-cloud-sun.svg',0),'WeatherCloudMoon':(f'{S}/svg/weather-cloud-moon.svg',0),'WeatherCloudRain':(f'{S}/svg/weather-cloud-rain.svg',0),'WeatherCloudDrizzle':(f'{S}/svg/weather-cloud-drizzle.svg',0),'WeatherCloudLightning':(f'{S}/svg/weather-cloud-lightning.svg',0),'WeatherCloudSnow':(f'{S}/svg/weather-cloud-snow.svg',0),'WeatherCloudHail':(f'{S}/svg/weather-cloud-hail.svg',0),'WeatherCloudFog':(f'{S}/svg/weather-cloud-fog.svg',0),'WeatherCloudSunRain':(f'{S}/svg/weather-cloud-sun-rain.svg',0),'WeatherCloudMoonRain':(f'{S}/svg/weather-cloud-moon-rain.svg',0),
}
# Icons.<...>.<Nombre> -> nombre Kotlin
MAPA={
 'ChevronRight':'ChevronRight','KeyboardArrowRight':'ChevronRight','ChevronLeft':'ChevronLeft','KeyboardArrowLeft':'ChevronLeft',
 'KeyboardArrowDown':'ChevronDown','ArrowDropDown':'ChevronDown','KeyboardArrowUp':'ChevronUp','ArrowBack':'ArrowLeft','ArrowForward':'ArrowRight',
 'EmojiEvents':'Trophy','Notifications':'Bell','NotificationsNone':'Bell','Map':'Map','CalendarMonth':'Calendar','Event':'Calendar','Timer':'Timer',
 'Close':'Close','InsertDriveFile':'File','Language':'Globe','Public':'Globe','FilterList':'ListFilter','Check':'Check','ShowChart':'TrendingUp',
 'Info':'Info','Terrain':'Mountain','SyncAlt':'ArrowRightLeft','Grain':'Grip','Description':'FileText','Tv':'Tv','TvOff':'TvOff','SportsScore':'Flag',
 'Flag':'Flag','Search':'Search','FileDownload':'FileDown','Cancel':'CircleX','Bedtime':'Moon','DarkMode':'Moon','Settings':'Settings','Place':'MapPin',
 'FavoriteBorder':'Heart','Favorite':'HeartFilled','EventBusy':'CalendarX','ChatBubbleOutline':'Message','SwapVert':'ArrowUpDown','MilitaryTech':'Medal',
 'LightMode':'Sun','FastRewind':'Rewind','CheckCircle':'CircleCheck','Brightness6':'Contrast','CalendarToday':'TabToday','SmartDisplay':'TabVideos',
}
FILLED_KEEP={'Notifications':'BellFilled'}   # Icons.Filled.Notifications = campana activa
def shapes(src):
    p=src if src.endswith('.svg') else f'{L}/{src}.svg'
    svg=SVG.parse(p)
    return [sh.as_path().d for sh in svg.shapes()]
out=['package app.calendariociclismo.android.ui.theme','',
 'import androidx.compose.ui.graphics.Color','import androidx.compose.ui.graphics.SolidColor','import androidx.compose.ui.graphics.StrokeCap',
 'import androidx.compose.ui.graphics.StrokeJoin','import androidx.compose.ui.graphics.PathFillType','import androidx.compose.ui.graphics.vector.ImageVector','import androidx.compose.ui.graphics.vector.addPathNodes',
 'import androidx.compose.ui.unit.dp','',
 '/**',' * Iconos de la familia de la web (Lucide, de trazo de 2 sobre 24) como',' * `ImageVector`, para que Android, iOS y la web compartan los mismos. Los de',
 ' * la barra inferior (`Tab…`) usan los vectores exactos de la barra de la web.',' * Generado desde los SVG; no editar a mano los trazados.',' */','object CCIcons {',
 '    private fun icon(name: String, fill: Int, vararg paths: String): ImageVector {',
 '        val builder = ImageVector.Builder(name = name, defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)',
 '        val black = SolidColor(Color.Black)',
 '        for (d in paths) {',
 '            builder.addPath(',
 '                pathData = addPathNodes(d),',
 '                fill = if (fill > 0) black else null,',
 '                stroke = if (fill < 2) black else null,',
 '                strokeLineWidth = 1.6f,',
 '                strokeLineCap = StrokeCap.Round,',
 '                strokeLineJoin = StrokeJoin.Round,',
 '                pathFillType = PathFillType.EvenOdd,',
 '            )',
 '        }',
 '        return builder.build()',
 '    }','']
for k,(src,fill) in ICONS.items():
    ds=shapes(src)
    args=', '.join('"%s"'%d for d in ds)
    out.append(f'    val {k}: ImageVector by lazy {{ icon("{k}", {fill}, {args}) }}')
out.append('}'); out.append('')
open(f'{B}/ui/theme/CCIcons.kt','w').write('\n'.join(out))
n=0; left={}
for f in glob.glob(f'{B}/**/*.kt',recursive=True):
    if f.endswith('CCIcons.kt'): continue
    s=open(f).read(); o=s
    def rep(m):
        style,name=m.group(1),m.group(2)
        if name in FILLED_KEEP and 'Filled' in style and 'AutoMirrored' not in style: return 'CCIcons.'+FILLED_KEEP[name]
        if name in MAPA: return 'CCIcons.'+MAPA[name]
        left[name]=left.get(name,0)+1; return m.group(0)
    s=re.sub(r'\bIcons\.((?:AutoMirrored\.)?(?:Filled|Outlined|Default|Rounded))\.([A-Za-z0-9]+)', rep, s)
    if s!=o:
        if 'import app.calendariociclismo.android.ui.theme.CCIcons' not in s and 'package app.calendariociclismo.android.ui.theme\n' not in s:
            s=re.sub(r'(\nimport [^\n]+\n)', lambda m: m.group(1)+'import app.calendariociclismo.android.ui.theme.CCIcons\n', s, count=1)
        open(f,'w').write(s); n+=1
print('archivos',n,'sin equivalencia',left)
