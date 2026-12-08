from __future__ import annotations

import re
import unicodedata

# Fine-grained, multi-label paper topics. These are not homepage declarations.
RULES = [
    ("fuzzing", "模糊测试与自动测试", "软件与漏洞", ["fuzz*", "coverage guided", "test generation"]),
    ("program-analysis", "程序分析与形式化验证", "软件与漏洞", ["program analysis", "static analysis", "dynamic analysis", "symbolic execution", "formal verification", "model checking", "taint analysis", "call graph", "mechanized", "safety and liveness"]),
    ("binary-analysis", "二进制分析与逆向", "软件与漏洞", ["binary analysis", "reverse engineering", "decompil*", "binary code", "stripped binary", "binaries", "binary disassembly", "binary level"]),
    ("memory-safety", "内存安全", "软件与漏洞", ["memory safety", "memory corruption", "use after free", "buffer overflow", "out of bounds", "memory isolation", "null pointer", "memory management", "sanitizer*"]),
    ("vulnerability", "漏洞挖掘与利用", "软件与漏洞", ["vulnerability", "vulnerabilities", "exploit*", "bug detection", "bug finding"]),
    ("supply-chain", "软件供应链与开源生态", "软件与漏洞", ["supply chain", "dependency confusion", "package manager", "software dependency", "open source security", "npm", "pypi", "software registries", "continuous integration"]),
    ("malware", "恶意软件与勒索软件", "软件与漏洞", ["malware", "ransomware", "rootkit", "trojan", "botnet"]),
    ("kernel-security", "操作系统与内核安全", "系统与硬件", ["kernel", "operating system", "system call", "privilege escalation"]),
    ("cloud-security", "云计算与容器安全", "系统与硬件", ["cloud security", "cloud computing", "container", "serverless", "virtual machine", "hypervisor", "kubernetes"]),
    ("tee-security", "可信执行与机密计算", "系统与硬件", ["trusted execution", "secure enclave", "confidential computing", "intel sgx", "trustzone", "intra enclave"]),
    ("side-channel", "侧信道与故障注入", "系统与硬件", ["side channel", "fault injection", "timing attack", "power analysis", "electromagnetic leakage"]),
    ("processor-security", "处理器与微架构安全", "系统与硬件", ["microarchitectur*", "spectre", "meltdown", "speculative execution", "rowhammer"]),
    ("firmware", "固件与嵌入式安全", "系统与硬件", ["firmware", "embedded system", "embedded device", "microcontroller"]),
    ("distributed-consensus", "拜占庭容错与分布式共识", "系统与硬件", ["bft", "byzantine", "consensus protocol", "reliable broadcast"]),
    ("network-traffic", "流量分析与入侵检测", "网络与应用", ["traffic analysis", "traffic classification", "intrusion detection", "network measurement", "website fingerprint*", "traffic fingerprint*", "malicious traffic", "traffic detection", "anomaly detection"]),
    ("denial-of-service", "拒绝服务与 DDoS 防御", "网络与应用", ["denial of service", "ddos", "redos", "flooding traffic"]),
    ("internet-infra", "DNS、路由与互联网基础设施", "网络与应用", ["dns", "bgp", "routing", "domain name", "internet infrastructure", "certificate transparency", "route origin"]),
    ("protocol-security", "协议与通信安全", "网络与应用", ["protocol security", "tls", "quic", "http", "https", "network protocol", "secure communication"]),
    ("web-security", "Web 与浏览器安全", "网络与应用", ["web security", "web application", "browser", "cross site", "javascript", "xss"]),
    ("mobile-security", "移动应用与 Android 安全", "网络与应用", ["android", "ios", "mobile app", "mobile security", "smartphone"]),
    ("wireless-security", "无线、蜂窝与 5G 安全", "网络与应用", ["wireless", "cellular", "5g", "lte", "wi fi", "bluetooth", "baseband"]),
    ("authentication", "认证、口令与访问控制", "网络与应用", ["authentication", "authorization", "access control", "password", "single sign on"]),
    ("captcha", "验证码与反自动化", "网络与应用", ["captcha*", "anti bot", "bot detection"]),
    ("blockchain", "区块链与智能合约安全", "网络与应用", ["blockchain", "ethereum", "smart contract", "cryptocurrency", "web3", "decentralized finance"]),
    ("cryptographic-protocols", "密码协议与安全证明", "密码与隐私", ["cryptograph*", "encryption", "cryptanalysis", "security proof", "digital signature", "threshold signature", "matrix commitment", "security notion*"]),
    ("mpc", "多方计算与安全聚合", "密码与隐私", ["multi party computation", "multiparty computation", "secure computation", "secret sharing", "secure aggregation", "2pc", "3pc", "zero sharing", "secure transformer inference"]),
    ("zk-proofs", "零知识证明", "密码与隐私", ["zero knowledge", "zk snark", "zk stark", "zkp", "snark", "stark"]),
    ("homomorphic-encryption", "同态加密", "密码与隐私", ["homomorphic encryption", "homomorphic computation", "fhe", "ckks"]),
    ("private-set-operations", "隐私集合运算与不经意传输", "密码与隐私", ["private set intersection", "private set union", "circuit psi", "oblivious transfer", "oblivious key value", "distributed point function"]),
    ("encrypted-database", "加密数据库与可搜索加密", "密码与隐私", ["encrypted database", "encrypted sql", "searchable encryption", "query recovery", "query leakage"]),
    ("steganography", "隐写与信息隐藏", "密码与隐私", ["steganograph*", "information hiding", "steganalysis"]),
    ("post-quantum", "后量子密码", "密码与隐私", ["post quantum", "quantum cryptography", "quantum key distribution", "lattice based"]),
    ("differential-privacy", "差分隐私", "密码与隐私", ["differential privacy", "differentially private"]),
    ("data-privacy", "数据隐私与匿名化", "密码与隐私", ["privacy", "anonymous", "anonymization", "de anonymization", "private information retrieval", "data protection"]),
    ("federated-learning", "联邦学习与隐私计算", "密码与隐私", ["federated learning", "federated analytics", "privacy preserving machine learning"]),
    ("membership-inference", "成员推断与模型反演", "AI 与感知", ["membership inference", "model inversion", "gradient inversion", "training data extraction", "data reconstruction"]),
    ("adversarial-examples", "对抗样本与模型鲁棒性", "AI 与感知", ["adversarial example", "adversarial attack", "adversarial machine learning", "adversarial perturbation", "robustness"]),
    ("model-backdoors", "模型后门与数据投毒", "AI 与感知", ["backdoor", "poison*", "trojaned model"]),
    ("model-theft", "模型窃取与知识产权保护", "AI 与感知", ["model extraction", "model stealing", "model theft", "model watermark", "ownership verification", "white box watermark", "dataset copyright"]),
    ("llm-security", "大模型安全与越狱", "AI 与感知", ["large language model", "llm", "jailbreak", "foundation model", "generative ai"]),
    ("prompt-injection", "提示注入与智能体安全", "AI 与感知", ["prompt injection", "indirect prompt", "agent security", "agentic", "llm agent"]),
    ("vision-security", "计算机视觉与图像安全", "AI 与感知", ["computer vision", "image classification", "object detection", "image recognition", "image processing", "image adversarial", "vision guided", "pointcloud", "point cloud"]),
    ("speech-security", "语音与音频安全", "AI 与感知", ["speech recognition", "speaker recognition", "audio", "voice cloning", "voice authentication", "ultrasonic", "speech translation"]),
    ("deepfake", "深度伪造与内容鉴伪", "AI 与感知", ["deepfake", "deep fake", "synthetic media", "face forgery", "image forgery", "document tampering"]),
    ("biometric", "人脸与生物特征安全", "AI 与感知", ["face recognition", "facial recognition", "biometric", "fingerprint authentication", "iris recognition", "face liveness"]),
    ("iot-security", "物联网与智能家居", "设备与场景", ["internet of things", "iot", "smart home", "smart device"]),
    ("automotive", "汽车、车联网与自动驾驶", "设备与场景", ["automotive", "vehicle", "autonomous driving", "self driving", "can bus", "v2x", "smart transportation"]),
    ("industrial", "工控与关键基础设施", "设备与场景", ["industrial control", "scada", "critical infrastructure", "power grid", "smart grid", "programmable logic controller"]),
    ("robot-drone", "机器人与无人机", "设备与场景", ["robot", "robotics", "drone", "unmanned aerial", "uav"]),
    ("wearable", "可穿戴与健康设备", "设备与场景", ["wearable", "smartwatch", "medical device", "healthcare", "health data", "pacemaker"]),
    ("physical-sensing", "传感器与网络物理系统", "设备与场景", ["cyber physical", "sensor spoofing", "lidar", "radar", "physical layer", "sensing"]),
    ("phishing", "钓鱼、诈骗与社会工程", "人因与治理", ["phishing", "scam", "fraud", "social engineering"]),
    ("usable-security", "可用安全与用户行为", "人因与治理", ["usable security", "user study", "user studies", "human factor", "user perception"]),
    ("content-safety", "内容安全与网络滥用", "人因与治理", ["misinformation", "disinformation", "online harassment", "content moderation", "abusive", "hate speech", "nsfw", "illicit drug"]),
    ("forensics", "数字取证与威胁情报", "人因与治理", ["forensics", "incident response", "threat intelligence", "attack investigation", "security operation", "apt attack", "cyber threat"]),
    ("security-provenance", "安全日志与攻击溯源", "人因与治理", ["system audit", "causality analysis", "provenance based", "endpoint detection", "system auditing"]),
]

# 中文研究关键词：用于匹配主页自述方向（论文语料为英文，不受影响）。
ZH_HINTS = {
    "fuzzing": ["模糊测试"], "program-analysis": ["程序分析", "形式化验证"],
    "binary-analysis": ["逆向工程", "二进制"], "memory-safety": ["内存安全"],
    "vulnerability": ["漏洞挖掘", "漏洞分析", "系统安全"], "supply-chain": ["软件供应链"],
    "malware": ["恶意代码", "恶意软件", "勒索软件", "僵尸网络"],
    "kernel-security": ["操作系统安全", "内核"], "cloud-security": ["云安全", "云计算安全", "容器安全"],
    "tee-security": ["可信执行环境", "机密计算", "安全飞地"], "side-channel": ["侧信道"],
    "processor-security": ["处理器安全", "芯片安全", "硬件安全"], "firmware": ["固件安全", "嵌入式安全"],
    "distributed-consensus": ["分布式共识", "拜占庭容错", "分布式系统"],
    "network-traffic": ["流量分析", "入侵检测"], "denial-of-service": ["拒绝服务"],
    "internet-infra": ["域名系统", "互联网基础设施"], "protocol-security": ["安全协议", "协议安全", "通信安全"],
    "web-security": ["web安全", "网页安全"], "mobile-security": ["移动安全", "安卓安全"],
    "wireless-security": ["无线安全", "5G安全", "无线网络"], "authentication": ["身份认证", "访问控制", "口令"],
    "captcha": ["验证码"], "blockchain": ["区块链"],
    "cryptographic-protocols": ["密码学", "加密", "密码协议", "数字签名"],
    "mpc": ["多方安全计算", "安全计算", "隐私计算"], "zk-proofs": ["零知识证明"],
    "homomorphic-encryption": ["同态加密"], "private-set-operations": ["隐私集合", "不经意传输"],
    "encrypted-database": ["可搜索加密", "加密数据库"], "steganography": ["隐写术", "信息隐藏"],
    "post-quantum": ["后量子密码", "量子密码"], "differential-privacy": ["差分隐私"],
    "data-privacy": ["隐私保护", "数据安全", "个人信息保护"], "federated-learning": ["联邦学习"],
    "membership-inference": ["成员推断"], "adversarial-examples": ["对抗样本", "对抗攻击", "鲁棒性"],
    "model-backdoors": ["后门攻击", "数据投毒", "投毒攻击"], "model-theft": ["模型窃取", "模型水印"],
    "llm-security": ["大模型", "大语言模型", "人工智能安全", "生成式人工智能"],
    "prompt-injection": ["提示注入", "智能体安全"], "vision-security": ["计算机视觉", "图像处理", "图像识别"],
    "speech-security": ["语音识别", "声纹", "音频安全"], "deepfake": ["深度伪造", "伪造检测", "内容鉴伪"],
    "biometric": ["生物特征识别", "人脸识别", "指纹识别", "虹膜识别"],
    "iot-security": ["物联网", "智能家居"], "automotive": ["车联网", "自动驾驶", "汽车安全"],
    "industrial": ["工业控制", "工控安全", "关键基础设施"], "robot-drone": ["无人机", "机器人"],
    "wearable": ["可穿戴", "智能穿戴"], "physical-sensing": ["信息物理系统", "传感器安全"],
    "phishing": ["钓鱼", "电信诈骗", "反欺诈"], "usable-security": ["可用安全", "用户研究"],
    "content-safety": ["内容安全", "虚假信息"], "forensics": ["数字取证", "电子取证", "威胁情报"],
    "security-provenance": ["攻击溯源", "审计日志"],
}
RULES = [(did, name, group, terms + ZH_HINTS.get(did, [])) for did, name, group, terms in RULES]

# Public filters use two levels; granular paper keywords remain internal evidence.
HIERARCHY = [
    ("software-systems", "软件与系统安全", [
        ("software-testing", "漏洞挖掘与软件测试", ["fuzzing", "vulnerability"]),
        ("program-analysis", "程序分析与形式化方法", ["program-analysis", "binary-analysis", "memory-safety"]),
        ("supply-chain", "软件供应链与开源安全", ["supply-chain"]),
        ("malware", "恶意软件分析与检测", ["malware"]),
        ("system-cloud", "操作系统与云安全", ["kernel-security", "cloud-security"]),
        ("hardware-trust", "硬件安全与可信计算", ["tee-security", "side-channel", "processor-security"]),
    ]),
    ("network-applications", "网络与应用安全", [
        ("protocol-security", "网络协议与通信安全", ["protocol-security", "internet-infra", "wireless-security"]),
        ("web-mobile", "Web 与移动应用安全", ["web-security", "mobile-security", "captcha"]),
        ("network-defense", "网络攻防与流量分析", ["network-traffic", "denial-of-service"]),
        ("blockchain", "区块链与分布式安全", ["blockchain", "distributed-consensus"]),
    ]),
    ("cryptography-privacy", "密码与隐私", [
        ("cryptography", "密码学与安全证明", ["cryptographic-protocols", "post-quantum", "zk-proofs", "steganography"]),
        ("secure-computation", "安全计算与隐私计算", ["mpc", "homomorphic-encryption", "private-set-operations", "federated-learning"]),
        ("data-privacy", "数据隐私与保护", ["data-privacy", "differential-privacy", "encrypted-database"]),
        ("authentication", "身份认证与访问控制", ["authentication"]),
    ]),
    ("ai-models", "AI 与模型安全", [
        ("machine-learning-security", "机器学习安全", ["membership-inference", "adversarial-examples", "model-backdoors", "model-theft"]),
        ("llm-security", "大模型与智能体安全", ["llm-security", "prompt-injection"]),
    ]),
    ("multimedia", "视觉、语音与多媒体", [
        ("vision-security", "计算机视觉与图像安全", ["vision-security"]),
        ("speech-security", "语音与音频安全", ["speech-security"]),
        ("biometric-media", "生物特征与内容鉴伪", ["biometric", "deepfake"]),
    ]),
    ("devices-scenarios", "物联网与场景安全", [
        ("iot-security", "物联网与嵌入式设备", ["iot-security", "firmware", "wearable"]),
        ("automotive", "汽车与自动驾驶安全", ["automotive"]),
        ("industrial-cps", "工控与网络物理系统", ["industrial", "physical-sensing"]),
        ("robot-drone", "机器人与无人机安全", ["robot-drone"]),
    ]),
    ("human-governance", "人因与安全治理", [
        ("usable-security", "可用安全与社会工程", ["usable-security", "phishing"]),
        ("forensics", "数字取证与攻击溯源", ["forensics", "security-provenance"]),
        ("content-safety", "内容安全与网络治理", ["content-safety"]),
    ]),
]


def normalized_text(value):
    value = unicodedata.normalize("NFKC", value or "").casefold()
    return re.sub(r"[^a-z0-9\u4e00-\u9fff]+", " ", value)


def term_hit(text, term):
    stem = term.removesuffix("*")
    suffix = r"[a-z]*" if term.endswith("*") else r"(?:s)?"
    return bool(re.search(r"(?<![a-z0-9])" + re.escape(stem) + suffix + r"(?![a-z0-9])", text))


def classify(title, abstract):
    title, text = normalized_text(title), normalized_text(f"{title} {abstract}")
    found = []
    for did, _, _, terms in RULES:
        hits = [t for t in terms if term_hit(text, t)]
        if hits:
            title_hits = sum(term_hit(title, t) for t in hits)
            found.append((did, 3 * title_hits + len(hits)))
    # Privacy and generic vulnerability are valid secondary labels, not exclusive buckets.
    return [d for d, _ in sorted(found, key=lambda item: (-item[1], item[0]))] or ["unclassified"]


def aggregate_directions(topic_ids):
    return [
        did for _, _, children in HIERARCHY for did, _, topics in children
        if set(topic_ids).intersection(topics)
    ] or ["unclassified"]


def direction_definitions():
    topic_names = {did: name for did, name, _, _ in RULES}
    return [
        {"id": did, "name": name, "group": group_name, "parent_id": group_id,
         "topic_ids": topics, "keywords": [topic_names[t] for t in topics]}
        for group_id, group_name, children in HIERARCHY for did, name, topics in children
    ] + [
        {"id": "unclassified", "name": "待分类论文", "group": "待核验",
         "parent_id": None, "topic_ids": ["unclassified"], "keywords": []}
    ]


def direction_group_definitions():
    return [
        {"id": gid, "name": name, "direction_ids": [did for did, _, _ in children]}
        for gid, name, children in HIERARCHY
    ]
