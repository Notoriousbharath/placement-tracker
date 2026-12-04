/**
 * Words that look like tech terms (capitalised, acronyms) but aren't. Lower-case.
 * Used by the unknown-tech detector.
 */
const WORDS = `
a about above across after again against all also always am among an and any are around as at be because been before being below between both but by can cannot could did do does doing down during each either else ever every few for from further get gets got had has have having he her here hers him his how however i if in into is it its itself just least less let like ll made make many may me might more most much must my need needs neither no nor not now of off often on once only or other others our ours out over own per please rather re same shall she should since so some such than that the their theirs them then there these they this those though through thus to too under until up upon us very via was we well were what when where whether which while who whom whose why will with within without would yet you your yours yourself

ability able about accountable achieve across action actively additional addition adapt advanced advantage agency agile ahead aim align allowance along ambitious analytical analyse analyze annual apply applicant applicants application applications apply approach approaches architect areas articulate aspects assess assist associate attention attitude attractive automate available award aware awesome
bachelor bachelors bachelor's background based basic basics be benefit benefits best better beyond big bonus brand bring build builder building builds business
can candidate candidates capabilities capable care career careers caring ceo challenges challenging change chance city clean clear client clients close closely code coding collaborate collaboration collaborative colleagues come comfortable commitment committed communicate communication company companies compensation competitive complete complex compliance computer concepts confidence confident connect consider consistent contribute contribution core corporate cost country create creating creative critical cross culture curiosity curious current currently customer customers cutting
daily data date day days deadline deadlines dedicated deep deeply define degree deliver delivering delivery demonstrated department deploy describe description design designer designs desire desired detail detailed details develop developer developers developing development different digital direct directly discuss disability diverse diversity do domain drive driven duties dynamic
eager early ease edge education effective efficient effort eligible email employee employees employer employment enable end energy engage engaging engineer engineering engineers enhance enjoy ensure enterprise entire entry environment equal equivalent essential etc evaluate every everyone evolving excellent exceptional excited exciting execute execution existing expand expect expectations experience experienced experiences expert expertise explore exposure extensive external
facing familiar familiarity fast feature features feedback field financial find first flexible focus focused follow following food forward founded founder framework frameworks free fresh friday friendly front frontend full fully fun function functional functions future
gain gender general generation global go goal goals good great grow growing growth guide guidance
hands happy hard health help helping high highly hire hiring holiday holidays home hours house human hybrid
idea ideal ideas identify impact implement implementation important improve improvement include includes including inclusive income individual industry information innovation innovative insights interest interested internal international internship interview interviews involved issue issues it item
job jobs join joining journey junior just
keen key knowledge known
large latest lead leader leaders leadership leading learn learning leave level levels leverage life like listen live local location long looking love
maintain maintaining manage management manager managing market master masters matter mature meet member members mentor mentoring mentorship methods metrics mid mindset minimum mission mobile model modern monday month months motivated move multiple
national native navigate needed network new next nice notice number
objectives office offer offers ok onsite open operate operations opportunities opportunity optimize order organization organisation organizational orientation origin outstanding overall ownership
paced package paid part partner partners passion passionate people perfect perform performance perks person personal plan planning platform platforms play please plus policy position positions positive possible potential practical practices preferred present principal priorities proactive problem problems process processes produce product production products professional proficiency proficient profile program programming progress project projects promote proud provide providing purpose
qualification qualifications quality quick quickly
range rapid rapidly reach ready real recruiter recruitment regular related relationship relevant reliable remote report reporting reports required requirement requirements research resolve resource resources respect responsibilities responsibility responsible result results resume review reward rewards right robust role roles run running
salary saturday scale schedule science scientist scope seamless secure see seeking self senior sense serve service services set shape share shift shipping should show significant similar simple skill skilled skills small smart software solid solution solutions solve solving someone source special specialist specific speed stack staff stakeholder stakeholders standard standards start startup state status stay step strategic strategy strong structure student students study success successful sunday super support supporting sure system systems
take talent talented task tasks team teams tech technical technique techniques technologies technology term thinking thrive thursday time timely title today together tool tools top total track training transform transparent travel tuesday type types
ui understand understanding unique university update updates upgrade use used user users using ux
valid value values variety various vision visit
want way ways web website wednesday week weekly welcome well wide willing win work workflow workflows working workplace world worldwide write writing written
year years yes
zero

january february march april may june july august september october november december
mon tue wed thu fri sat sun
india indian bangalore bengaluru hyderabad pune chennai mumbai delhi ncr noida gurgaon gurugram kolkata ahmedabad kochi coimbatore jaipur indore chandigarh trivandrum mysore usa us uk europe london singapore dubai canada germany remote apac emea asia america americas north south east west

hr it ctc lpa inr usd be btech b.tech mtech m.tech mca bca bsc msc me mba bs ms phd cs cse ece ceo cto cfo coo vp svp evp wfh wfo kpi kpis okr okrs sla slas roi faq na eod pf esop esops ist pst est utc gmt am pm mnc mncs saas paas iaas b2b b2c d2c api apis sde sde1 sde2 sde3 swe sse ii iii iv jd asap note eeo eoe lgbtq lgbtqia cv dei poc mvp qa ai ide os pc id url urls ok tbd fyi q1 q2 q3 q4 fy hq ui/ux ux/ui gpa cgpa nda r&d p&l m&a
inc ltd llc llp pvt limited private corp corporation co group technologies solutions systems services labs global consulting consultancy infotech software tech
backend back-end fullstack full-stack uis apps app server servers client database databases microservice frontends backends cloud web mobile tooling infra prod devs
fintech edtech healthtech insurtech proptech regtech adtech martech agritech legaltech cleantech foodtech deeptech climatetech wealthtech
southeast northeast southwest northwest asia africa pacific latam mena gcc emirates gulf
pos braintrust
canada waterloo toronto ontario vancouver montreal quebec ottawa calgary california seattle washington texas austin dallas york francisco boston chicago atlanta denver sunnyvale cupertino kirkland redmond zurich dublin ireland paris france berlin munich germany amsterdam netherlands poland warsaw krakow london england scotland japan tokyo china beijing shanghai shenzhen hong kong taiwan taipei korea seoul sydney melbourne australia brazil mexico israel aviv spain madrid barcelona sweden stockholm switzerland italy milan malaysia indonesia jakarta vietnam philippines manila thailand bangkok uae saudi arabia riyadh qatar doha kenya nigeria egypt pakistan bangladesh nepal lanka colombo
content chat client clients side subresource integrity messaging privacy safety trust policy policies consumer billions millions research infrastructure search maps meet mail gmail calendar photos workspace assistant youtube deepmind alphabet google microsoft amazon apple facebook meta adobe ibm netflix uber airbnb
linkedin naukri glassdoor indeed instahire wellfound angellist
`;

export const STOPWORDS = new Set(
  WORDS.split(/\s+/)
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean),
);
