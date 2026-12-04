package app.calendariociclismo.android.util

import androidx.compose.ui.graphics.Color

/**
 * Colores de equipo del diseño (Figma «calendarioCiclismo»): fondo, texto y
 * tres franjas de las losetas de Fichajes y del banner de la ficha de equipo.
 * Espejo de `js/fichajes-figma-colors.js` de la web y de iOS. Clave: teamId.
 * Un equipo sin entrada usa los colores del panel y sus franjas de maillot.
 */
object FichajesFigmaColors {
    class Entry(bg: Long, text: Long, s1: Long, s2: Long, s3: Long) {
        val bg: Color = Color(bg)
        val text: Color = Color(text)
        val stripes: List<Color> = listOf(Color(s1), Color(s2), Color(s3))
    }

    private val table: Map<String, Entry> = mapOf(
        "team_1776703130449_us300h" to Entry(0xFF0154E5, 0xFFF5F8FD, 0xFF0154E5, 0xFF2596BE, 0xFFB63F29), // Alpecin-Premier Tech
        "team_1776703182999_kk2zsf" to Entry(0xFF172750, 0xFFF5F8FD, 0xFF172750, 0xFF4BB2B1, 0xFFDB2126), // Bahrain Victorious
        "team_1776703256882_74u3ve" to Entry(0xFF040F50, 0xFFF5F8FD, 0xFF040F50, 0xFFDB2126, 0xFF80D5AC), // Decathlon CMA CGM Team
        "team_1776703309015_k4ixyq" to Entry(0xFFE6379A, 0xFFF5F8FD, 0xFFE6379A, 0xFFFFFFFF, 0xFFEE8FC7), // EF Education - EasyPost
        "team_1776703473947_q1b5i9" to Entry(0xFF1170CE, 0xFFF5F8FD, 0xFF1170CE, 0xFFFFFFFF, 0xFFE90D1B), // Groupama-FDJ United
        "team_1776702799483_dan5zs" to Entry(0xFF003162, 0xFFF5F8FD, 0xFF003162, 0xFFFFF200, 0xFFE10600), // Lidl-Trek
        "team_1776703552614_pyqigh" to Entry(0xFFAD1510, 0xFFF5F8FD, 0xFFAD1510, 0xFFFFFFFF, 0xFF490303), // Lotto Intermarché
        "team_1776702163218_ebmy3d" to Entry(0xFF2159DB, 0xFFF5F8FD, 0xFF2159DB, 0xFFFAFAFB, 0xFFE5E910), // Movistar Team
        "team_1777379215624_qymkfj" to Entry(0xFF9FB7B2, 0xFFF5F8FD, 0xFF9FB7B2, 0xFFEBF0F0, 0xFFF39159), // Netcompany INEOS
        "team_1776703625379_kbsull" to Entry(0xFF86B5C9, 0xFFF5F8FD, 0xFF86B5C9, 0xFFFF00FF, 0xFFF4873E), // NSN Cycling Team
        "team_1776703052816_uexbsk" to Entry(0xFF507AD4, 0xFFF5F8FD, 0xFF507AD4, 0xFFE3E5F1, 0xFFE22F42), // Red Bull - BORA - hansgrohe
        "team_1776703755811_lbaphb" to Entry(0xFF152645, 0xFFF5F8FD, 0xFF152645, 0xFFFFFFFF, 0xFF09FF00), // Soudal Safety Jogger
        "team_1776703840961_zz7puu" to Entry(0xFF5A239B, 0xFFF5F8FD, 0xFF5A239B, 0xFFFFFFFF, 0xFF38E600), // Team Jayco AlUla
        "team_1776703895660_c8mgkk" to Entry(0xFF323A68, 0xFFF5F8FD, 0xFF323A68, 0xFFFFFFFF, 0xFFFD782E), // Team Picnic PostNL
        "team_1776702578134_2wdzno" to Entry(0xFFF1D623, 0xFF10233F, 0xFFF1D623, 0xFF1D1B31, 0xFFFF363C), // Team Visma | Lease a Bike
        "team_1776702951716_ezxsdy" to Entry(0xFFFFFFFF, 0xFF10233F, 0xFFFFFFFF, 0xFFFF0000, 0xFF000000), // UAE Team Emirates XRG
        "team_1776703993260_yubupk" to Entry(0xFFE32C31, 0xFFF5F8FD, 0xFFE32C31, 0xFFFFD568, 0xFFE32C31), // Uno-X Mobility
        "team_1776704087509_e6azyq" to Entry(0xFF3ABEE4, 0xFFF5F8FD, 0xFF3ABEE4, 0xFFE3E843, 0xFFFFFFFF), // XDS Astana Team
        "team_1776705387471_62ymrg" to Entry(0xFF4D9FBD, 0xFFF5F8FD, 0xFF4D9FBD, 0xFFFFFFFF, 0xFF4D9FBD), // Bardiani CSF 7 Saber
        "team_1776714380056_7kzbtn" to Entry(0xFF5B3D79, 0xFFF5F8FD, 0xFF5B3D79, 0xFFFFFFFF, 0xFFE42676), // Burgos-Burpellet-BH
        "team_1776704786623_drt3pq" to Entry(0xFF235637, 0xFFF5F8FD, 0xFF235637, 0xFFFFFFFF, 0xFF48BC59), // Caja Rural-Seguros RGA
        "team_1776704301126_0xf7vk" to Entry(0xFF873238, 0xFFF5F8FD, 0xFF873238, 0xFFE0C225, 0xFFA9001A), // Cofidis
        "team_1776714490672_r88dfo" to Entry(0xFFF16C2D, 0xFFF5F8FD, 0xFFF16C2D, 0xFFFFFFFF, 0xFF9D1D2D), // Euskaltel-Euskadi
        "team_1776705480088_lg1a43" to Entry(0xFF151A38, 0xFFF5F8FD, 0xFF151A38, 0xFF5BBBC4, 0xFFEC1C24), // MBH Bank Proteam
        "team_1776750124382_p457m5" to Entry(0xFF5C111E, 0xFFF5F8FD, 0xFF5C111E, 0xFFA7884B, 0xFF5C111E), // Modern Adventure Factor Cycling
        "team_1776704474025_wuq3wr" to Entry(0xFF272A4A, 0xFFF5F8FD, 0xFF272A4A, 0xFFFFFFFF, 0xFFC79443), // Pinarello-Q36.5 Pro Cycling Team
        "team_1776705681103_iohs0z" to Entry(0xFF184876, 0xFFF5F8FD, 0xFF184876, 0xFFFFFF20, 0xFFFD711A), // Solution Tech Nippo Rali
        "team_1776714541189_3v5tpl" to Entry(0xFF0B233F, 0xFFF5F8FD, 0xFF0B233F, 0xFF3E9C35, 0xFFFFFFFF), // Team Novo Nordisk
        "team_1776705783470_ii0i0m" to Entry(0xFFFF0C29, 0xFFF5F8FD, 0xFFFF0C29, 0xFFFFFFFF, 0xFF006733), // Team Hayf Sports VisitMalta
        "team_1776705081939_olxbwj" to Entry(0xFFFFFFFF, 0xFF10233F, 0xFFFFFFFF, 0xFF1A8CE2, 0xFFFE8A22), // TotalEnergies
        "team_1776704584941_aeypqm" to Entry(0xFF0C0B10, 0xFFF5F8FD, 0xFF0C0B10, 0xFFD61F2B, 0xFF0C0B10), // Tudor Pro Cycling Team
        "team_1776705190489_lx26od" to Entry(0xFF2DBAE5, 0xFFF5F8FD, 0xFF2DBAE5, 0xFFEE008C, 0xFF242E9F), // Unibet Rose Rockets
        "team_1776714655588_6ae9cr" to Entry(0xFF152645, 0xFFF5F8FD, 0xFF152645, 0xFFFFFFFF, 0xFF09FF00), // AG Insurance - Soudal Team
        "team_1780079086533_019dq3" to Entry(0xFF3B43A0, 0xFFF5F8FD, 0xFF3B43A0, 0xFFFA4043, 0xFF91D6EB), // Canyon//SRAM Scalable Capital
        "team_1776714955304_ng13hf" to Entry(0xFFE6379A, 0xFFF5F8FD, 0xFFE6379A, 0xFFFFFFFF, 0xFFEE8FC7), // EF Education
        "team_1776715017170_w96ftz" to Entry(0xFF19181F, 0xFFF5F8FD, 0xFF19181F, 0xFF017DF4, 0xFFFB0206), // FDJ United - SUEZ
        "team_1776715068053_p0pqch" to Entry(0xFFF85616, 0xFFF5F8FD, 0xFFF85616, 0xFFFFFFFF, 0xFF292331), // Fenix-Premier Tech
        "team_1776715116251_asy20x" to Entry(0xFF080029, 0xFFF5F8FD, 0xFF080029, 0xFFF15F22, 0xFF430754), // Human Powered Health
        "team_female_lidl_trek" to Entry(0xFF003162, 0xFFF5F8FD, 0xFF003162, 0xFFFFF200, 0xFFE10600), // Lidl - Trek
        "team_1776715134951_nufhxh" to Entry(0xFF5A239B, 0xFFF5F8FD, 0xFF5A239B, 0xFFFFFFFF, 0xFF38E600), // Liv-AlUla-Jayco
        "team_female_movistar" to Entry(0xFF2159DB, 0xFFF5F8FD, 0xFF2159DB, 0xFFFAFAFB, 0xFFE5E910), // Movistar Team
        "team_female_picnic_postnl" to Entry(0xFF323A68, 0xFFF5F8FD, 0xFF323A68, 0xFFFFFFFF, 0xFFFD782E), // Team Picnic PostNL
        "team_1776715284567_76xqkf" to Entry(0xFF060F1E, 0xFFF5F8FD, 0xFF060F1E, 0xFFE4D057, 0xFF5F94B6), // Team SD Worx - Protime
        "team_female_visma" to Entry(0xFFF1D623, 0xFF10233F, 0xFFF1D623, 0xFF1D1B31, 0xFFFF363C), // Team Visma | Lease a Bike
        "team_uae_l_imad_2026" to Entry(0xFFFFFFFF, 0xFF10233F, 0xFFFFFFFF, 0xFF501B6D, 0xFF000000), // UAE Team L'IMAD
        "team_female_unox" to Entry(0xFFE32C31, 0xFFF5F8FD, 0xFFE32C31, 0xFFFFD568, 0xFFE32C31), // Uno-X Mobility
        "team_52caa8d69d274529" to Entry(0xFF873238, 0xFFF5F8FD, 0xFF873238, 0xFFE0C225, 0xFFA9001A), // Cofidis Women Team
        "69279497-940e-4168-ae38-ef59ec547950" to Entry(0xFF040F50, 0xFFF5F8FD, 0xFF040F50, 0xFFDB2126, 0xFF80D5AC), // Decathlon CMA CGM
        "team_1776715516916_9d8gwc" to Entry(0xFFD6B2D0, 0xFF10233F, 0xFFD6B2D0, 0xFF622444, 0xFFF3426A), // Laboral Kutxa - Fundación Euskadi
        "team_47f82f2c644743bd" to Entry(0xFFAD1510, 0xFFF5F8FD, 0xFFAD1510, 0xFFFFFFFF, 0xFF490303), // Lotto Intermarche Ladies
        "team_1776715615381_8kbwig" to Entry(0xFF2E59BA, 0xFFF5F8FD, 0xFF2E59BA, 0xFFFFFFFF, 0xFFE73664), // Ma Petite Entreprise
        "team_1776715672148_9njdjy" to Entry(0xFF242633, 0xFFF5F8FD, 0xFF242633, 0xFFD83633, 0xFFFFFFFF), // Mayenne Monbana My Pie
        "team_female_st_michel_auber93" to Entry(0xFFFE6903, 0xFFF5F8FD, 0xFFFE6903, 0xFF059651, 0xFFFFFFFF), // St Michel - Preference Home - Auber93
        "team_1776715791581_5z1fd7" to Entry(0xFF004FA8, 0xFFF5F8FD, 0xFF004FA8, 0xFFFFFFFF, 0xFF000000), // VolkerWessels Cycling Team
    )

    fun forTeam(teamId: String?): Entry? = teamId?.let { table[it] }
}
