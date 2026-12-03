# 醒狮飞驰 · Lion Rush

2D canvas 俯视赛车游戏：骑一辆醒狮造型防撞架的改装踏板摩托，在端午市集的岭南骑楼街区窄巷赛道上竞速。3 圈，8 辆车（你 + 7 辆 AI 摩托），终点是挂红灯笼的牌坊拱门。

[![Lion Rush](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000) [![Rank](https://make.fun/badge/best-racing-game-20261202-2000/lwl2023160440-sudo/lion-rush/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000) [![Reward](https://make.fun/badge/best-racing-game-20261202-2000/lwl2023160440-sudo/lion-rush/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

## 玩法

- **操作**：方向键 / WASD 转向与油门刹车，空格漂移过弯（漂移攒加速，松开后小喷），鼠标也可点屏幕上的油门/刹车按钮；P 暂停，M 静音，R 重开。
- **选车**：开局三选一——醒狮号（均衡）、赤兔（极速）、灵猫（操控），三辆车起步、极速、转向手感各不相同。
- **赛道**：一条闭合窄巷赛道，两个发夹弯、一个 S 弯、一段直道冲刺区。弯道前有黄色刹车点提示线，提前刹车才有奖励。
- **道具与障碍**：路面水洼减速、彩球可撞开得分、粽子道具加速（端午彩蛋）；撞墙或摊位减速并冒火花。
- **HUD**：圈数、速度、名次、小地图同屏可见；漂移攒满有加速条提示。

## 本地运行

```sh
node serve.ts
# 打开 http://localhost:8080
```

纯静态文件，无构建步骤，不联网，不加载任何外部素材：画面全部程序化绘制，音效全部 WebAudio 合成。

## 截图

`screenshots/` 里是游戏实机渲染的三张截图（标题屏 / 进行中 / 冲线），用 `?shot=start|play|end&seed=1` 摆拍模式在无头 Chrome 里截取。
