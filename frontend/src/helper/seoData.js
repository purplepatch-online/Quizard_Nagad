/**
 * SEO & AEO Metadata Configuration
 * Contains optimized titles, descriptions, keywords, and JSON-LD schemas
 * structured specifically for both Search Engine and Answer Engine Optimization (AEO).
 */

const defaultKeywords = "quizard, quizard live, nagad quiz, online quiz, quiz game bangladesh, play and win, trivia game, free quiz online, কুইজ, কুইজার্ড, নগদ কুইজ, অনলাইন কুইজ, ফ্রি কুইজ গেম, বাংলাদেশ কুইজ";

export const seoData = {
  home: {
    title: "Quizard | Online Quiz Game | কুইজার্ড অনলাইন কুইজ",
    description: "Play online quiz games on Quizard. Test your general knowledge with our interactive trivia. কুইজ খেলুন, ট্রিভিয়া গেম খেলুন এবং আপনার জ্ঞান পরীক্ষা করুন কুইজার্ড-এ।",
    keywords: `${defaultKeywords}, online quiz, free quiz, play quiz online, general knowledge quiz, GK quiz, trivia quiz, quiz game, quiz competition, daily quiz, instant quiz`,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        "name": "Quizard Live",
        "alternateName": ["কুইজার্ড", "Quizard Game"],
        "url": "https://quizard.live",
        "potentialAction": {
          "@type": "SearchAction",
          "target": "https://quizard.live/search?q={search_term_string}",
          "query-input": "required name=search_term_string"
        },
        "description": "Play free online quiz games in English & Bengali. Enhance your general knowledge with daily trivia competitions.",
        "inLanguage": ["en", "bn"]
      },
      {
        "@context": "https://schema.org",
        "@type": "Organization",
        "name": "Quizard Live",
        "url": "https://quizard.live",
        "logo": "https://quizard.live/logo512.png",
        "description": "The ultimate online trivia and quiz platform for knowledge evaluation and engaging gameplay.",
        "sameAs": [
          "https://www.facebook.com/quizard.live"
        ]
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
          {
            "@type": "Question",
            "name": "What is an online quiz, and how can I play on Quizard?",
            "acceptedAnswer": {
              "@type": "Answer",
              "text": "An online quiz is a digital competition testing your knowledge. On Quizard, you can play trivia across domains like GK, Sports, and Current Affairs easily from any device without downloading an app."
            }
          },
          {
            "@type": "Question",
            "name": "Online quiz কি?",
            "acceptedAnswer": {
              "@type": "Answer",
              "text": "অনলাইন কুইজ হলো ইন্টারনেটের মাধ্যমে অংশগ্রহণ করা যায় এমন কুইজ প্রতিযোগিতা। কুইজার্ডে আপনি ঘরে বসেই বিভিন্ন ক্যাটাগরিতে কুইজ খেলতে পারেন।"
            }
          },
          {
            "@type": "Question",
            "name": "How do quiz games work on Quizard Live?",
            "acceptedAnswer": {
              "@type": "Answer",
              "text": "Quiz games present a series of multiple-choice questions within a time limit. Higher accuracy and faster response times yield better scores, which determine your rank on the leaderboard."
            }
          },
          {
            "@type": "Question",
            "name": "Are there benefits to playing quiz and trivia games daily?",
            "acceptedAnswer": {
              "@type": "Answer",
              "text": "Yes, playing quiz and trivia games daily can significantly improve cognitive memory, enhance general knowledge, and stimulate mental agility while serving as fun entertainment."
            }
          }
        ]
      }
    ]
  },
  leader: {
    title: "Quizard Leaderboard | Top Quiz Players Rank",
    description: "Check the top quiz players on Quizard Live. Find your rank on the global leaderboard. কুইজার্ড লিডারবোর্ডে সেরা খেলোয়াড়দের তালিকা দেখুন।",
    keywords: "quiz leaderboard, top quiz players, score based quiz, competitive quiz, quiz ranking, কুইজ লিডারবোর্ড, সেরা কুইজ খেলোয়াড়",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://quizard.live" },
        { "@type": "ListItem", "position": 2, "name": "Leaderboard", "item": "https://quizard.live/leaderboard" }
      ]
    }
  },
  winner: {
    title: "Quizard Winners | Top Scorers & Champions",
    description: "See the latest champions and winners of Quizard live competitions. কুইজার্ড প্রতিযোগিতার বিজয়ীদের তালিকা দেখুন।",
    keywords: "quiz winners, top scorers, leaderboard quiz, quiz champions, কুইজ বিজয়ী, সেরা খেলোয়াড়",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://quizard.live" },
        { "@type": "ListItem", "position": 2, "name": "Winners", "item": "https://quizard.live/winner" }
      ]
    }
  },
  profile: {
    title: "My Profile | Quizard Progress & Stats",
    description: "Manage your Quizard profile, track your progress, check your historical scores, and boost your rank. আপনার কুইজার্ড প্রোফাইল এবং কুইজ ট্র্যাক করুন।",
    keywords: "quiz profile, player stats, track progress, quiz history, প্রোফাইল, প্রোগ্রেস ট্র্যাক",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "ProfilePage",
      "name": "Quizard User Account",
      "url": "https://quizard.live/profile",
      "description": "User profile dashboard indicating trivia performance on Quizard."
    }
  },
  referral: {
    title: "Refer & Earn | Quizard Referral Program",
    description: "Invite your friends to play Quizard and earn verified rewards. বন্ধুদের ইনভাইট করুন এবং রিওয়ার্ড পান।",
    keywords: "refer quiz, invite friends, share quiz, refer and earn, বন্ধুদের ইনভাইট করুন",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      "mainEntity": [
        {
          "@type": "Question",
          "name": "How does the Quizard referral program work to refer friends?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Navigate to the Refer & Earn section, copy your unique referral link, and share it. When friends join and play using your link, both of you can earn exclusive bonuses."
          }
        }
      ]
    }
  },
  help: {
    title: "Help & Support | Quizard FAQs",
    description: "Find expert answers and solutions to frequently asked questions about Quizard. সাহায্য ও সহযোগিতা।",
    keywords: "quiz help, support, quizard customer service, faq, how to play, সাহায্য ও সহযোগিতা",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      "mainEntity": [
        {
          "@type": "Question",
          "name": "Is Quizard free to play?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Quizard operates a freemium model. Many campaigns and standard trivia quizzes are completely free to play, while premium tournaments might require entry."
          }
        }
      ]
    }
  },
  wordly: {
    title: "Wordly English Word Game | Daily Vocabulary Challenge",
    description: "Play Quizard's Wordly! Guess the daily English word to test your vocabulary. ওয়ার্ডলি ইংরেজি শব্দ খেলা খেলুন।",
    keywords: "word game, word puzzle, daily wordly, vocabulary game, English word guessing game, শব্দ খেলা",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "VideoGame",
      "name": "Wordly on Quizard",
      "genre": ["Word Puzzle Game", "Educational"],
      "gameLocation": "Online",
      "description": "A daily vocabulary-building word puzzle requiring players to guess the hidden English word."
    }
  },
  campaign: {
    title: "Special Campaign | Exclusive Quizard Offers",
    description: "Participate in Quizard specialty campaigns for exclusive gaming challenges. কুইজার্ডের বিশেষ ক্যাম্পেইনে যোগ দিন।",
    keywords: "quiz campaign, special rewards, quizard offer, বিশেষ ক্যাম্পেইন, কুইজ অফার",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://quizard.live" },
        { "@type": "ListItem", "position": 2, "name": "Campaign", "item": "https://quizard.live/campaign" }
      ]
    }
  },
  campaign2: {
    title: "Mega Campaign | Win Big on Quizard",
    description: "Join the Quizard mega campaign. Answer competitive trivia accurately and efficiently to win top prizes. মেগা প্রাইজ জেতার সুযোগ পান।",
    keywords: "quizard exclusive campaign, mega prize quiz, nagad mega quiz, কুইজ ক্যাম্পেইন, মেগা প্রাইজ",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://quizard.live" },
        { "@type": "ListItem", "position": 2, "name": "Mega Campaign", "item": "https://quizard.live/campaign2" }
      ]
    }
  },
  campaign3: {
    title: "Tournament Campaign | Competitive Quiz League",
    description: "Compete in high-stakes Quizard tournaments. Test endurance and speed trivia knowledge. কুইজার্ড টুর্নামেন্ট ক্যাম্পেইনে অংশ নিন।",
    keywords: "quiz tournament campaign, competitive quiz, real reward quiz, টুর্নামেন্ট ক্যাম্পেইন",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://quizard.live" },
        { "@type": "ListItem", "position": 2, "name": "Tournament Campaign", "item": "https://quizard.live/campaign3" }
      ]
    }
  },
  campaign4: {
    title: "Sports Quiz Campaign | Cricket & Football Trivia",
    description: "Show off your sports expertise with Quizard's dedicated sports quiz campaign. স্পোর্টস কুইজ ক্যাটাগরি।",
    keywords: "sports quiz campaign, cricket quiz, football quiz, world cup quiz, nagad sports quiz, স্পোর্টস কুইজ",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://quizard.live" },
        { "@type": "ListItem", "position": 2, "name": "Sports Campaign", "item": "https://quizard.live/campaign4" }
      ]
    }
  },
  campaign5: {
    title: "Super Mega Quiz | Ultimate Quizard Challenge",
    description: "Dominate the leaderboard in the Super Mega Quiz campaign. কুইজার্ড মেগা ক্যাম্পেইনে অংশ নিন।",
    keywords: "mega quiz campaign, top scorer prize, quiz challenge, মেগা কুইজ, লিডারবোর্ড",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://quizard.live" },
        { "@type": "ListItem", "position": 2, "name": "Super Mega Campaign", "item": "https://quizard.live/campaign5" }
      ]
    }
  },
  campaign6: {
    title: "BCS Preparation Quiz | BD Jobs General Knowledge",
    description: "Test and upgrade your BCS & job preparation with targeted general knowledge quizzes. বিসিএস কুইজ ক্যাম্পেইন দিয়ে আপনার প্রস্তুতি যাচাই করুন।",
    keywords: "BCS quiz, BD job preparation quiz, general knowledge BCS, bcs campaign, বিসিএস কুইজ, চাকরি প্রস্তুতি",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "EducationEvent",
      "name": "BCS Prep Master Quiz",
      "description": "An educational quiz aimed at students and job-seekers preparing for BCS exams."
    }
  },
  campaign7: {
    title: "Daily Instant Quiz | Everyday Winning Challenges",
    description: "Play short daily quizzes on Quizard. Keep your brain engaging with fast trivia. কুইজার্ড ডেইলি কুইজ খেলুন।",
    keywords: "daily quiz campaign, instant quiz, play everyday, ডেইলি কুইজ, প্রতিদিন কুইজ",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://quizard.live" },
        { "@type": "ListItem", "position": 2, "name": "Daily Campaign", "item": "https://quizard.live/campaign7" }
      ]
    }
  },
  campaign8: {
    title: "Sports Quiz Campaign | Football & World Cup Trivia",
    description: "Prove your sports knowledge in Quizard's sports quiz campaign. Answer football & world cup trivia to win top prizes. স্পোর্টস কুইজ ক্যাম্পেইনে অংশ নিন।",
    keywords: "sports quiz campaign, football quiz, world cup quiz, nagad sports quiz, স্পোর্টস কুইজ",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://quizard.live" },
        { "@type": "ListItem", "position": 2, "name": "Sports Campaign", "item": "https://quizard.live/campaign8" }
      ]
    }
  },
  campaign9: {
    title: "Quizard Game Zone | Play All Quizzes on One Platform",
    description: "Quizard is your only game zone — play Islamic Quiz, Sports Quiz, Quiz Tournament, and Mind Masters all on one platform. কুইজার্ড আপনার একমাত্র গেম জোন, সব কুইজ এক প্ল্যাটফর্মে খেলুন।",
    keywords: "quizard game zone, all quizzes one platform, islamic quiz, sports quiz, quiz tournament, mind masters quiz, কুইজার্ড গেম জোন, সব কুইজ এক প্ল্যাটফর্মে",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://quizard.live" },
        { "@type": "ListItem", "position": 2, "name": "Game Zone", "item": "https://quizard.live/campaign9" }
      ]
    }
  },
  rewards: {
    title: "Quizard Rewards Repository | Claim Active Prizes",
    description: "View accrued rewards and claim your documented prizes directly from Quizard. কুইজার্ডে আপনার জেতা পুরস্কারগুলো দেখুন।",
    keywords: "quiz rewards, claim prizes, winner dashboard, পুরস্কার জিতুন, রিওয়ার্ড",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "name": "Quizard Rewards",
      "description": "User portal for tracking and fulfilling quiz competition rewards."
    }
  },
  tc: {
    title: "Terms & Conditions | Quizard Live Policies",
    description: "Read the official comprehensive operational rules, data policies, and terms for playing on Quizard Live. কুইজার্ড ব্যবহারের শর্তাবলী।",
    keywords: "quiz terms, rules, conditions, data policy, terms of service, কুইজ শর্তাবলী",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "name": "Terms and Conditions",
      "description": "Official rules, terms, and regulatory conditions for Quizard."
    }
  },
  privacy: {
    title: "Privacy Policy | Quizard Live Data Protection",
    description: "Read how Quizard collects, uses, protects and shares your personal information, including Nagad payment data, cookies and analytics. কুইজার্ডের গোপনীয়তা নীতি ও তথ্য সুরক্ষা।",
    keywords: "quizard privacy policy, data policy, personal information, nagad data protection, cookies, meta pixel, google analytics, গোপনীয়তা নীতি, তথ্য সুরক্ষা",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "name": "Privacy Policy",
      "url": "https://quizard.live/privacy-policy",
      "description": "How Quizard collects, uses, protects and shares personal information of its users."
    }
  },
  islamicQuiz: {
    title: "ইসলামিক কুইজ চ্যালেঞ্জ | Islamic Quiz | Quizard",
    description: "ইসলামিক কুইজ চ্যালেঞ্জে অংশ নিন। সাপ্তাহিক ৳৩০ সাবস্ক্রিপশনে কুইজ খেলুন এবং ৪০০০ টাকা পর্যন্ত ক্যাশ প্রাইজ জিতুন। Play Islamic Quiz Challenge on Quizard and win Nagad cash prizes.",
    keywords: "islamic quiz, ইসলামিক কুইজ, quizard islamic quiz, রমজান কুইজ, নগদ ইসলামিক কুইজ, ইসলামিক প্রশ্নোত্তর",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://quizard.live" },
        { "@type": "ListItem", "position": 2, "name": "Tournaments", "item": "https://quizard.live/tournaments" },
        { "@type": "ListItem", "position": 3, "name": "Islamic Quiz Challenge", "item": "https://quizard.live/tournaments/islamic-quiz" }
      ]
    }
  },
  sportsQuiz: {
    title: "স্পোর্টস কুইজ অ্যারেনা | Sports Quiz | Quizard",
    description: "স্পোর্টস কুইজ অ্যারেনায় খেলুন। ফুটবল ও খেলাধুলার প্রশ্নে প্রতিযোগিতা করুন এবং ৩০০ টাকা পর্যন্ত সাপ্তাহিক ক্যাশ প্রাইজ জিতুন। Play Sports Quiz Arena on Quizard.",
    keywords: "sports quiz, স্পোর্টস কুইজ, cricket quiz bangladesh, football quiz, quizard sports arena, নগদ স্পোর্টস কুইজ",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://quizard.live" },
        { "@type": "ListItem", "position": 2, "name": "Tournaments", "item": "https://quizard.live/tournaments" },
        { "@type": "ListItem", "position": 3, "name": "Sports Quiz Arena", "item": "https://quizard.live/tournaments/sports" }
      ]
    }
  },
  brainPowerQuiz: {
    title: "মাইন্ড মাস্টার্স কুইজ | BCS Quiz Preparation | Quizard",
    description: "মাইন্ড মাস্টার্স কুইজে BCS, চাকরি ও অ্যাডমিশন প্রস্তুতির প্রশ্নে প্রতিযোগিতা করুন। Play BCS preparation quiz on Quizard and win ৩০০০ টাকা cash prize.",
    keywords: "mind masters quiz, bcs quiz, মাইন্ড মাস্টার্স কুইজ, বিসিএস কুইজ, job preparation quiz, admission quiz, quizard bcs preparation",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://quizard.live" },
        { "@type": "ListItem", "position": 2, "name": "Tournaments", "item": "https://quizard.live/tournaments" },
        { "@type": "ListItem", "position": 3, "name": "Mind Masters Quiz", "item": "https://quizard.live/tournaments/brain-power" }
      ]
    }
  },
  eidTournament: {
    title: "কুইজ টুর্নামেন্ট | Quiz Tournament | Quizard",
    description: "কুইজ টুর্নামেন্টে অংশ নিন এবং স্মার্ট টিভি, স্মার্টফোন ও বড় ক্যাশ প্রাইজ জিতুন। Join Quiz Tournament on Quizard and win mega prizes.",
    keywords: "eid tournament, ঈদ টুর্নামেন্ট, mega quiz tournament, quizard eid quiz, নগদ মেগা টুর্নামেন্ট, ঈদ কুইজ প্রতিযোগিতা",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://quizard.live" },
        { "@type": "ListItem", "position": 2, "name": "Tournaments", "item": "https://quizard.live/tournaments" },
        { "@type": "ListItem", "position": 3, "name": "Quiz Tournament", "item": "https://quizard.live/tournaments/eid-tournament" }
      ]
    }
  },
  tournaments: {
    title: "Quizard Tournaments | Live Trivia Combat",
    description: "Enroll in scheduled Quizard live tournaments. Face off dynamically against vast user bases. কুইজার্ড টুর্নামেন্টে অংশ নিন।",
    keywords: "quiz tournament, live quiz competition, trivia battle, multiplayer quiz, কুইজ টুর্নামেন্ট",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      "mainEntity": [
        {
          "@type": "Question",
          "name": "What exactly are Quizard Live Tournaments?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Quizard Tournaments are real-time synchronous competitive trivia events where hundreds of players answer simultaneously under a strict ticking clock to test their merit and win top tier bounties."
          }
        }
      ]
    }
  },
  quiz: {
    title: "Play Quiz Live Now | Start Quizard Challenge",
    description: "Jump instantly into a gaming session. Test your IQ and knowledge span right away on Quizard. এখনই কুইজ খেলা শুরু করুন।",
    keywords: "play quiz now, start quiz, live quiz session, test your iq, এখনই কুইজ খেলুন",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "VideoGame",
      "name": "Quizard Online Quiz Arena",
      "genre": ["Quiz Game", "Trivia", "Educational"],
      "gamePlatform": "Web Browser",
      "applicationCategory": "GameApplication",
      "operatingSystem": "Any",
      "description": "Real-time interactive quiz gameplay in English and Bangla."
    }
  },

  other_services: {
    title: "Other Services | Play & Win | Quizard",
    description: "Explore a variety of other services on Quizard. Play quizzes on science, sports, international affairs, and more. অন্যান্য সার্ভিস এবং কুইজ বেছে নিন।",
    keywords: "quizard other services, other quiz topics, science quiz, sports quiz, choose services, অন্যান্য সার্ভিস",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://quizard.live" },
        { "@type": "ListItem", "position": 2, "name": "Other Services", "item": "https://quizard.live/other-services" }
      ]
    }
  },
  result: {
    title: "Quiz Results | Your Quizard Performance",
    description: "View your final quiz results, accuracy, and score. See how you performed on the latest trivia challenges. আপনার কুইজের ফলাফল দেখুন।",
    keywords: "quiz results, trivia score, quiz performance, my score, কুইজের ফলাফল",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "name": "Quiz Results",
      "description": "User performance and score summary for completed quizzes on Quizard."
    }
  },
  subscription: {
    title: "Premium Subscriptions | Quizard Pro",
    description: "Unlock exclusive campaigns, unlimited play, and premium rewards with a Quizard subscription. প্রিমিয়াম সাবস্ক্রিপশন প্ল্যান দেখুন।",
    keywords: "quiz subscription, quizard premium, premium quiz, subscribe to play, কুইজ সাবস্ক্রিপশন",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "name": "Quizard Subscriptions",
      "description": "Premium tier enrollment portal for Quizard platform."
    }
  },
  trial: {
    title: "Free Trial | Quizard Premium Preview",
    description: "Start your free trial and experience premium Quizard features today without commitments. কুইজার্ডের ট্রায়াল শুরু করুন।",
    keywords: "quizard free trial, premium test, quiz trial, ফ্রি ট্রায়াল, কুইজ ট্রায়াল",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "name": "Quizard Free Trial",
      "description": "Trial access for Quizard premium features."
    }
  },

  default: {
    title: "Quizard | Online Quiz Game | কুইজার্ড অনলাইন কুইজ",
    description: "Play online quiz games on Quizard. Test your knowledge and enjoy daily trivia. কুইজ খেলুন এবং আপনার জ্ঞান পরীক্ষা করুন।",
    keywords: defaultKeywords,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        "name": "Quizard Live",
        "url": "https://quizard.live"
      }
    ]
  }
};
